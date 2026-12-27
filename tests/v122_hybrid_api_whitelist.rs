use std::net::IpAddr;

use app::http::middleware::api_access::{is_ip_allowed, is_origin_allowed, parse_allowed_origins, parse_cidr};
use laravel::testing::prelude::*;

#[laravel::test]
async fn cidr_matcher_handles_ipv4_ipv6_mapped_v4_and_fails_closed(_app: Application) -> laravel::Result<()> {
    // Blank allows all (until operator configures API_ALLOWED_CIDRS)
    let public_ip: IpAddr = "203.0.113.55".parse().unwrap();
    assert!(is_ip_allowed(public_ip, ""));
    assert!(is_ip_allowed(public_ip, "   "));

    // Standard subnet & bare IP matching
    let rules = "127.0.0.1, 10.20.0.0/16, 192.168.1.10/32, 2001:db8::/32";
    assert!(is_ip_allowed("127.0.0.1".parse().unwrap(), rules));
    assert!(is_ip_allowed("10.20.99.5".parse().unwrap(), rules));
    assert!(is_ip_allowed("192.168.1.10".parse().unwrap(), rules));
    assert!(is_ip_allowed("2001:db8::1".parse().unwrap(), rules));
    // IPv4-mapped IPv6 on dual-stack Linux Docker sockets
    assert!(is_ip_allowed("::ffff:10.20.1.2".parse().unwrap(), rules));
    assert!(!is_ip_allowed("192.168.1.11".parse().unwrap(), rules));
    assert!(!is_ip_allowed(public_ip, rules));

    // Prefix 0 handles shift cleanly without overflow
    assert!(parse_cidr("0.0.0.0/0").unwrap().matches(public_ip));
    assert!(parse_cidr("192.168.1.0/33").is_none());

    // Malformed non-empty config MUST fail closed (never open API to all)
    assert!(!is_ip_allowed(public_ip, "not-a-valid-cidr"));

    Ok(())
}

#[laravel::test]
async fn origin_allowlist_blocks_wildcards_paths_and_external_ecosystems(_app: Application) -> laravel::Result<()> {
    let parsed = parse_allowed_origins(
        "*, https://portal.sekolah.sch.id/, https://evil.com/path, javascript:alert(1), https://app.yayasan.sch.id:8443",
    );
    assert_eq!(
        parsed,
        vec![
            "https://portal.sekolah.sch.id".to_owned(),
            "https://app.yayasan.sch.id:8443".to_owned(),
        ]
    );

    let allowed = "https://portal.sekolah.sch.id, https://app.yayasan.sch.id:8443";
    assert!(is_origin_allowed(
        "https://portal.sekolah.sch.id",
        Some("https://spmb.sekolah.sch.id"),
        allowed
    ));
    // Same-origin allowed automatically
    assert!(is_origin_allowed(
        "https://spmb.sekolah.sch.id",
        Some("https://spmb.sekolah.sch.id"),
        ""
    ));
    // External ecosystems blocked
    assert!(!is_origin_allowed(
        "https://script.google.com",
        Some("https://spmb.sekolah.sch.id"),
        allowed
    ));
    assert!(!is_origin_allowed(
        "https://external-portal.example",
        Some("https://spmb.sekolah.sch.id"),
        allowed
    ));
    // Scheme downgrade blocked
    assert!(!is_origin_allowed(
        "http://spmb.sekolah.sch.id",
        Some("https://spmb.sekolah.sch.id"),
        ""
    ));

    Ok(())
}

#[laravel::test]
async fn api_routes_allow_server_to_server_and_reject_disallowed_cross_origin(app: Application) -> laravel::Result<()> {
    // Direct request without Origin header works (server-to-server)
    app.get("/api/version").await.assert_ok();

    // Cross-origin request from unapproved external ecosystems rejected with 403 & no ACAO
    for blocked in ["https://script.google.com", "https://external-portal.example"] {
        let res = app.get("/api/version").header("Origin", blocked).await;
        assert_eq!(res.status().as_u16(), 403, "origin {blocked} must be blocked");
        assert_eq!(res.header("access-control-allow-origin"), None);
    }

    Ok(())
}
