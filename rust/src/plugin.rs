// Copyright (c) 2016 Tony Kuzub, contributor and maintainer (i@like.audio). Licensed under the Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0). Ward-Beck Systems is a trademark (Ward-Beck.com - Ward-Beck.ca).
//! The P160 rack plugs in /api/pods.

use wbs_plugin::reply::loads_obj;
use wbs_plugin::{json_reply, Plugin, RouteResult};

struct PodsPlugin;

impl Plugin for PodsPlugin {
    wbs_plugin::endpoints!();
    fn name(&self) -> &'static str {
        "pods"
    }

    fn devices(&self) -> Vec<wbs_plugin::Device> {
        crate::devices()
    }

    fn get(&self, path: &str, _query: &str) -> Option<RouteResult> {
        match path {
            "/api/pods" => Some(Ok(json_reply(&crate::status()))),
            _ => None,
        }
    }

    fn post(&self, path: &str, body: &str) -> Option<RouteResult> {
        match path {
            "/api/pods" => Some(loads_obj(body).and_then(|d| crate::post(&d)).map(|v| json_reply(&v))),
            _ => None,
        }
    }
}

/// Plug the POD16s into the host.
pub fn plug() {
    wbs_plugin::register(&PodsPlugin);
    wbs_plugin::path::provide(hop);
    wbs_plugin::params::declare(params());
    // the POD16s receive again once the MXL engine is up
    std::thread::spawn(|| {
        std::thread::sleep(std::time::Duration::from_secs(3));
        crate::start();
    });
}

/// The signal path of a POD16's output (wbs_plugin::path): its two inputs and the crossfade between them.
fn hop(flow: &str) -> Option<wbs_plugin::path::Hop> {
    use wbs_plugin::path::Hop;
    if !flow.starts_with("wbs-pod-") {
        return None;
    }
    let st = crate::status();
    let (id, p) = st["pods"].as_object()?.iter().find(|(id, _)| crate::out_flow_id(id) == flow)?;
    let mut h = Hop::new().flow(p["in1"].as_str().unwrap_or("")).flow(p["in2"].as_str().unwrap_or(""));
    let key = p["duck_in"].as_str().unwrap_or("");
    if !key.is_empty() {
        h = h.flow(key);
    }
    let g = p["gain_db"].as_array().map(|v| v.iter().map(|x| format!("{:+.1} dB", x.as_f64().unwrap_or(-120.0))).collect::<Vec<_>>()).unwrap_or_default();
    Some(h.step(format!(
        "{}: {} fade, {} s, {}, INPUT {} selected{}{}",
        crate::shown_name(id),
        p["mode"].as_str().unwrap_or(""),
        p["time_s"].as_f64().unwrap_or(0.0),
        if p["manual"].as_bool().unwrap_or(false) { "MANUAL" } else { "AUTO" },
        p["select"],
        if p["duck"].as_bool().unwrap_or(false) { ", DUCK on (half-way)" } else { "" },
        if g.len() == 2 { format!(", gains INPUT 1 {} / INPUT 2 {}", g[0], g[1]) } else { String::new() },
    )))
}

/// The P160 rack's five POD16s (POD16, POD16.2 … POD16.5) for the registry (wbs_plugin::params: IS-07, IS-12, the
/// API card, LOGIC): pods/<n>/…. A POD16 is made the first time it is set, so until then its values read nothing.
pub fn params() -> Vec<wbs_plugin::params::Param> {
    use wbs_plugin::params::Param;
    const M: &str = "pods";
    const A: &str = "/api/pods";
    let mut v = Vec::new();
    for n in 1..=5 {
        let id = if n == 1 { "POD16".to_string() } else { format!("POD16.{n}") };
        let (p, l, r) = (format!("pods/{n}"), id.clone(), format!("/pods/{id}"));
        let b = |key: &str| format!(r#"{{"id": "{id}", "{key}": $v}}"#);
        v.push(Param::options(M, format!("{p}/mode"), format!("{l} · MODE"), &["log", "cross", "v"]).read(A, format!("{r}/mode")).write(A, b("mode")));
        v.push(Param::boolean(M, format!("{p}/manual"), format!("{l} · MANUAL")).read(A, format!("{r}/manual")).write(A, b("manual")));
        v.push(Param::number(M, format!("{p}/input"), format!("{l} · INPUT"), 1.0, 2.0, "", 1.0).read(A, format!("{r}/select")));
        v.push(Param::action(M, format!("{p}/input/1"), format!("{l} · INPUT 1")).write(A, format!(r#"{{"id": "{id}", "select": 1}}"#)).on_air());
        v.push(Param::action(M, format!("{p}/input/2"), format!("{l} · INPUT 2")).write(A, format!(r#"{{"id": "{id}", "select": 2}}"#)).on_air());
        v.push(Param::boolean(M, format!("{p}/duck"), format!("{l} · DUCK")).read(A, format!("{r}/duck")).write(A, b("duck")).on_air());
        v.push(Param::number(M, format!("{p}/time"), format!("{l} · FADE TIME"), crate::TIME_MIN, crate::TIME_MAX, "s", 0.01).read(A, format!("{r}/time_s")).write(A, b("time_s")));
        v.push(Param::number(M, format!("{p}/fader"), format!("{l} · FADER"), 0.0, 1.0, "", 0.01).read(A, format!("{r}/fader")).write(A, b("fader")).on_air());
        v.push(Param::text(M, format!("{p}/in1"), format!("{l} · INPUT 1 SOURCE")).read(A, format!("{r}/in1")).write(A, b("in1")).on_air());
        v.push(Param::text(M, format!("{p}/in2"), format!("{l} · INPUT 2 SOURCE")).read(A, format!("{r}/in2")).write(A, b("in2")).on_air());
        v.push(Param::text(M, format!("{p}/duck_in"), format!("{l} · DUCKER SOURCE")).read(A, format!("{r}/duck_in")).write(A, b("duck_in")).on_air());
    }
    v
}

#[cfg(test)]
mod tests {
    #[test]
    fn every_parameter_reads_a_value_and_its_body_parses() {
        // made in memory only (a POST would save pods.json over the live Tap's)
        for id in ["POD16", "POD16.2", "POD16.3", "POD16.4", "POD16.5"] {
            crate::pod(id).unwrap();
        }
        let st = crate::status();
        for p in super::params() {
            if let Some((_, ptr)) = &p.get {
                assert!(st.pointer(ptr).is_some(), "{} reads nothing at {ptr}", p.path);
            }
            let probe = match &p.kind {
                wbs_plugin::params::Kind::Enum(o) => serde_json::json!(o[0]),
                wbs_plugin::params::Kind::Text => serde_json::json!(""),
                _ => serde_json::json!(0),
            };
            if p.set.is_some() {
                p.body(&probe).unwrap_or_else(|e| panic!("{e}"));
            }
        }
    }
}
