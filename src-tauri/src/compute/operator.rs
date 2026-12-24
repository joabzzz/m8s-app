//! Stock Mesh v0. Only the configured plugin ever receives operator commands.
//! The webview cannot supply an executable, target, quote, provider or budget.
use super::*;
use anyhow::{Context, ensure};
use std::process::Stdio;
use tokio::io::AsyncWriteExt;

pub(super) struct Operator {
    plugin: PathBuf,
    plan_path: PathBuf,
    plan: Value,
    target: Value,
}

impl Operator {
    pub(super) fn load(plugin: PathBuf, plan_path: PathBuf, plan: Value) -> anyhow::Result<Self> {
        executable(&plugin)?;
        ensure!(
            plan["model"] == "glimmer-30b" && plan.get("attachment").is_none(),
            ERROR
        );
        let target = read_private(Path::new(plan["token_target"].as_str().context(ERROR)?))?;
        ensure!(
            target["schema"] == "m8s.token-target/v0"
                && target["admission"] == "token-only-provider-trusted"
                && target["node_id"].is_string()
                && target["mesh_id"].is_string(),
            ERROR
        );
        Ok(Self {
            plugin,
            plan_path,
            plan,
            target,
        })
    }

    async fn call(&self, cli: &Path, request: Value) -> anyhow::Result<Value> {
        ensure!(read_private(&self.plan_path)? == self.plan, ERROR);
        if request["operation"] != "remove" {
            ensure!(
                read_private(Path::new(
                    self.plan["token_target"].as_str().context(ERROR)?
                ))? == self.target,
                ERROR
            );
        }
        let mut child = tokio::process::Command::new(&self.plugin)
            .arg("--request")
            .env_clear()
            .env("M8S_CLI", cli)
            .env("M8S_V0_PLAN", &self.plan_path)
            .env("PATH", "/usr/bin:/bin:/usr/sbin:/sbin")
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true)
            .spawn()?;
        child
            .stdin
            .take()
            .context(ERROR)?
            .write_all(&serde_json::to_vec(&request)?)
            .await?;
        let out = tokio::time::timeout(Duration::from_secs(38), child.wait_with_output()).await??;
        ensure!(out.status.success() && out.stdout.len() <= 262144, ERROR);
        let mut value: Value = serde_json::from_slice(&out.stdout)?;
        ensure!(
            value["schema"] == "m8s.operator/v0" && value["result"].is_object(),
            ERROR
        );
        Ok(value["result"].take())
    }

    pub(super) async fn action(&self, compute: &Compute, verb: &str) -> anyhow::Result<Value> {
        let cli = &compute.config.cli;
        if verb == "down" {
            let result = self.call(cli, json!({"operation":"remove"})).await?;
            ensure!(result["removal_requested"] == true, ERROR);
            return Ok(result);
        }
        ensure!(
            verb == "up" && self.snapshot(compute).await?["stage"] == "idle",
            ERROR
        );
        let catalog = self.call(cli, json!({"operation":"offers"})).await?;
        ensure!(catalog["account_id"] == compute.account, ERROR);
        let q = &self.plan["request"]["quote"];
        let seconds = q["runtime_seconds"]
            .as_u64()
            .context(ERROR)?
            .checked_add(q["cleanup_seconds"].as_u64().context(ERROR)?)
            .filter(|v| *v <= 1800)
            .context(ERROR)?;
        let (offer, machine) = best_offer(&catalog, seconds).context("No eligible RTX 3090")?;
        let quote = self
            .call(
                cli,
                json!({"operation":"quote","offer_id":offer,"machine_id":machine}),
            )
            .await?;
        ensure!(
            quote["cap_micro_usd"] == compute.cap
                && quote["estimated_reserve_micro_usd"]
                    .as_u64()
                    .is_some_and(|v| v > 0 && v <= compute.cap)
                && quote["prices"]["offer_id"] == offer
                && quote["prices"]["provider_reported_gpu"]["name"] == "RTX 3090"
                && quote["model"] == "Muse Glimmer 30B · token-only v0"
                && quote["target"]["node_id"] == self.target["node_id"]
                && quote["target"]["mesh_id"] == self.target["mesh_id"]
                && quote["certificate_verified"] == false
                && quote["admission"] == "token-only-provider-trusted",
            ERROR
        );
        let id = quote["quote_id"].as_str().context(ERROR)?;
        let launched = self
            .call(cli, json!({"operation":"launch","quote_id":id}))
            .await?;
        ensure!(launched["accepted"] == true, ERROR);
        Ok(launched)
    }

    pub(super) async fn snapshot(&self, compute: &Compute) -> anyhow::Result<Value> {
        let current = self
            .call(&compute.config.cli, json!({"operation":"status"}))
            .await?;
        ensure!(
            current["model"] == "glimmer-30b"
                && current["certificate_verified"] == false
                && current["admission"] == "token-only-provider-trusted"
                && current["target"]["node_id"] == self.target["node_id"]
                && current["target"]["mesh_id"] == self.target["mesh_id"],
            ERROR
        );
        let stage = if current["provider_confirmed_removed"] == true {
            "removed"
        } else if current["removal_requested"] == true {
            "removing"
        } else if current["attempt_consumed"] == false && current["provider_configured"] == true {
            "idle"
        } else if current["attempt_consumed"] != true
            || current["expires_at"]
                .as_i64()
                .is_none_or(|v| v <= chrono::Utc::now().timestamp())
        {
            "uncertain"
        } else if current["ready"] == true && current["node_id"].is_string() {
            "ready"
        } else if current["worker_status"].is_object() {
            "loading"
        } else {
            "provisioning"
        };
        let quote = &self.plan["request"]["quote"];
        let example_rate = quote["compute_hourly"]
            .as_u64()
            .zip(quote["storage_hourly"].as_u64())
            .and_then(|(gpu, disk)| gpu.checked_add(disk))
            .filter(|rate| *rate > 0);
        Ok(
            json!({"enabled":true,"stage":stage,"model":GLIMMER.name,"cap_micro_usd":compute.cap,
          "expires_at":current["expires_at"],"node_id":current["node_id"],"token_only":true,
          "session_minutes":self.plan["request"]["quote"]["runtime_seconds"].as_u64().map(|s|s/60),
          "example_hourly_micro_usd":example_rate,
          "cache_bytes":current["worker_status"]["cache_file_bytes"].as_u64(),
          "inference_verified":current["inference_verified"] == true}),
        )
    }

    pub(super) async fn endpoint(&self, compute: &Compute) -> anyhow::Result<(u16, &'static str)> {
        let port = u16::try_from(self.target["api_port"].as_u64().context(ERROR)?)?;
        ensure!(port != 0, ERROR);
        let listed = compute.get_json(port, "/v1/models").await?;
        let rows = listed["data"].as_array().context(ERROR)?;
        ensure!(
            listed["object"] == "list"
                && listed["error"].is_null()
                && rows
                    .iter()
                    .filter(|row| row["id"] == GLIMMER.request)
                    .count()
                    == 1,
            ERROR
        );
        Ok((port, GLIMMER.request))
    }
}

// Compare the bounded session costs, including the 64 GB transfer reserve.
fn best_offer(catalog: &Value, seconds: u64) -> Option<(u64, u64)> {
    catalog["offers"]
        .as_array()?
        .iter()
        .filter_map(|o| {
            if o["qualified_for_profile"] != true
                || o["gpu_name"] != "RTX 3090"
                || o["gpu_count"] != 1
            {
                return None;
            }
            let compute = o["compute_micro_usd_per_hour"].as_u64()?;
            let storage = o["storage_micro_usd_per_hour"].as_u64()?;
            let transfer = o["transfer_micro_usd_per_gb"].as_u64()?;
            let cost = (u128::from(compute) + u128::from(storage)) * u128::from(seconds)
                + u128::from(transfer) * 64 * 3600;
            Some((cost, o["id"].as_u64()?, o["machine_id"].as_u64()?))
        })
        .min()
        .map(|(_, id, machine)| (id, machine))
}

#[test]
fn cheap_gpu_can_be_more_expensive_after_transfer() {
    let offer = |id, compute, transfer, valid| json!({"id":id,"machine_id":55,"qualified_for_profile":valid,"gpu_name":"RTX 3090","gpu_count":1,"compute_micro_usd_per_hour":compute,"storage_micro_usd_per_hour":10000,"transfer_micro_usd_per_gb":transfer});
    let catalog =
        json!({"offers":[offer(1,190000,4000,true),offer(2,260000,0,true),offer(3,80000,0,false)]});
    assert_eq!(best_offer(&catalog, 1500), Some((2, 55)));
    assert_eq!(best_offer(&json!({"offers":[]}), 1500), None);
}

#[tokio::test]
async fn token_operator_quotes_once_and_separates_stop_from_removal() {
    use std::os::unix::fs::PermissionsExt;
    let temp = tempfile::tempdir().unwrap();
    let root = temp.path().canonicalize().unwrap();
    std::fs::set_permissions(&root, std::fs::Permissions::from_mode(0o700)).unwrap();
    let write = |name: &str, data: &str, mode| {
        let file = root.join(name);
        std::fs::write(&file, data).unwrap();
        std::fs::set_permissions(&file, std::fs::Permissions::from_mode(mode)).unwrap();
        file
    };
    let target = write(
        "target",
        r#"{"schema":"m8s.token-target/v0","admission":"token-only-provider-trusted","node_id":"client","mesh_id":"mesh"}"#,
        0o600,
    );
    let plan = json!({"model":"glimmer-30b","token_target":target,"request":{"quote":{"runtime_seconds":1200,"cleanup_seconds":240}}});
    let path = write("plan", &plan.to_string(), 0o600);
    let plugin = write(
        "plugin",
        r#"#!/usr/bin/env python3
import json, os, pathlib, sys
root = pathlib.Path(os.environ["M8S_V0_PLAN"]).parent
request = json.load(sys.stdin)
op = request['operation']
target = dict(node_id='client', mesh_id='mesh')
base = dict(target=target, admission='token-only-provider-trusted', certificate_verified=False)
if op == 'status':
    result = dict(base, model='glimmer-30b', provider_configured=True,
        attempt_consumed=(root/'intent').exists(), expires_at=4102444800,
        removal_requested=(root/'stop').exists(), provider_confirmed_removed=(root/'removed').exists())
elif op == 'offers':
    result = dict(account_id=42, offers=[dict(qualified_for_profile=True,gpu_name='RTX 3090',gpu_count=1,
        id=7,machine_id=99,compute_micro_usd_per_hour=250000,storage_micro_usd_per_hour=1000,transfer_micro_usd_per_gb=0)])
elif op == 'quote':
    assert request['offer_id']==7 and request['machine_id']==99
    result = dict(base,model='Muse Glimmer 30B · token-only v0',quote_id='synthetic',cap_micro_usd=1000000,
        estimated_reserve_micro_usd=500000,prices=dict(offer_id=7,provider_reported_gpu=dict(name='RTX 3090')))
elif op == 'launch':
    assert request['quote_id']=='synthetic'
    (root/'intent').touch(exist_ok=False)
    result = dict(accepted=True)
elif op == 'remove':
    (root/'stop').touch()
    result = dict(removal_requested=True)
print(json.dumps(dict(schema='m8s.operator/v0', result=result)))
"#,
        0o700,
    );
    let compute = Compute {
        operator: Some(Operator::load(plugin.clone(), path, plan).unwrap()),
        profile: GLIMMER,
        config: Config {
            cli: plugin,
            control_directory: root.clone(),
        },
        attempt: root.clone(),
        cap: 1_000_000,
        image: "synthetic".into(),
        account: 42,
        http: reqwest::Client::new(),
        action: Mutex::new(()),
        history: Mutex::new(vec![]),
    };
    compute.command("up").await.unwrap();
    assert_eq!(compute.snapshot().await.unwrap()["stage"], "provisioning");
    assert!(compute.command("up").await.is_err());
    compute.request_down().await.unwrap();
    assert_eq!(compute.snapshot().await.unwrap()["stage"], "removing");
    write("removed", "", 0o600);
    assert_eq!(compute.snapshot().await.unwrap()["stage"], "removed");
}
