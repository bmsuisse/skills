//! TLS for Postgres (Azure Database for `PostgreSQL` requires it): rustls with the `ring` provider, no OpenSSL.
//!
//! The server certificate is always verified (chain and host name) whenever TLS is used, by the *operating system's*
//! verifier (`rustls-platform-verifier`): the Windows certificate store and `CryptoAPI`, the macOS keychain, and on
//! Linux the system CA bundle (minimal container images need the `ca-certificates` package). A private CA that is not in
//! the OS store can be added as a PEM file through `PGSSLROOTCERT` (libpq's variable).

use std::path::PathBuf;
use std::sync::Arc;

use rustls::ClientConfig;
use rustls::pki_types::CertificateDer;
use rustls::pki_types::pem::PemObject;
use rustls_platform_verifier::Verifier;
use tokio_postgres::Config;
use tokio_postgres::config::{Host, SslMode};
use tokio_postgres_rustls::MakeRustlsConnect;

#[derive(Debug, thiserror::Error)]
pub enum TlsError {
    #[error("PGSSLROOTCERT {path}: {reason}")]
    RootCert { path: PathBuf, reason: String },
    #[error("rustls: {0}")]
    Rustls(#[from] rustls::Error),
}

/// A connector for `tokio-postgres`. Whether TLS is used at all is decided by the connection string's `sslmode`
/// (see [`parse_config`]); once it is, the certificate is verified.
///
/// # Errors
/// `PGSSLROOTCERT` points at an unreadable file or one without any certificate, or the OS verifier cannot start.
pub fn connector() -> Result<MakeRustlsConnect, TlsError> {
    let builder = ClientConfig::builder();
    let verifier =
        Verifier::new_with_extra_roots(extra_roots()?, builder.crypto_provider().clone())?;
    let config = builder
        .dangerous()
        .with_custom_certificate_verifier(Arc::new(verifier))
        .with_no_client_auth();
    Ok(MakeRustlsConnect::new(config))
}

fn extra_roots() -> Result<Vec<CertificateDer<'static>>, TlsError> {
    let Some(path) = std::env::var_os("PGSSLROOTCERT") else {
        return Ok(Vec::new());
    };
    let path = PathBuf::from(path);
    let fail = |reason: String| TlsError::RootCert {
        path: path.clone(),
        reason,
    };
    let certs = CertificateDer::pem_file_iter(&path)
        .map_err(|e| fail(e.to_string()))?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| fail(e.to_string()))?;
    if certs.is_empty() {
        return Err(fail("no certificate found".to_owned()));
    }
    Ok(certs)
}

/// Parses the connection string and picks a safe default `sslmode`.
///
/// - `sslmode=verify-full` / `verify-ca` (what Azure's docs show) are accepted: `tokio-postgres` does not know them,
///   and [`connector`] verifies the certificate whenever TLS is used anyway.
/// - `prefer` (also what a missing `sslmode` means) is never allowed to fall back to plain text over the network: a
///   remote host gets `require`. `localhost`, loopback addresses and unix sockets get `disable` instead: that traffic
///   never leaves the machine, and a local server with a self-signed certificate (e.g. Debian's packaged Postgres)
///   would otherwise fail verification instead of working. `require` and `disable` are taken as written.
///
/// # Errors
/// The string is not a valid Postgres connection string.
pub fn parse_config(database_url: &str) -> Result<Config, tokio_postgres::Error> {
    let url = database_url
        .replace("sslmode=verify-full", "sslmode=require")
        .replace("sslmode=verify-ca", "sslmode=require");
    let mut config: Config = url.parse()?;
    if config.get_ssl_mode() == SslMode::Prefer {
        let remote = config.get_hosts().iter().any(is_remote);
        config.ssl_mode(if remote {
            SslMode::Require
        } else {
            SslMode::Disable
        });
    }
    Ok(config)
}

fn is_remote(host: &Host) -> bool {
    match host {
        Host::Tcp(name) => !matches!(name.as_str(), "localhost" | "127.0.0.1" | "::1"),
        #[cfg(unix)]
        Host::Unix(_) => false,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn ssl_mode(url: &str) -> SslMode {
        parse_config(url).expect("valid url").get_ssl_mode()
    }

    #[test]
    fn a_connector_can_be_built() {
        connector().expect("default roots load");
    }

    #[test]
    fn remote_hosts_require_tls_by_default() {
        let url = "postgres://u:p@myserver.postgres.database.azure.com:5432/app";
        assert_eq!(ssl_mode(url), SslMode::Require);
    }

    #[test]
    fn local_hosts_default_to_plain_text() {
        for host in ["localhost", "127.0.0.1", "[::1]"] {
            let url = format!("postgres://u:p@{host}:5432/app");
            assert_eq!(ssl_mode(&url), SslMode::Disable, "{host}");
        }
    }

    #[test]
    fn require_and_disable_are_taken_as_written() {
        let remote = "postgres://u:p@db.example.com/app";
        assert_eq!(
            ssl_mode(&format!("{remote}?sslmode=disable")),
            SslMode::Disable
        );
        assert_eq!(
            ssl_mode("postgres://u:p@localhost/app?sslmode=require"),
            SslMode::Require
        );
    }

    #[test]
    fn prefer_never_falls_back_to_plain_text_over_the_network() {
        let remote = "postgres://u:p@db.example.com/app";
        assert_eq!(
            ssl_mode(&format!("{remote}?sslmode=prefer")),
            SslMode::Require
        );
        // Another parameter that merely contains the text must not count as an sslmode setting.
        assert_eq!(
            ssl_mode(&format!("{remote}?application_name=sslmode=foo")),
            SslMode::Require
        );
        assert_eq!(
            ssl_mode("host=db.example.com user=u application_name=sslmode=foo"),
            SslMode::Require
        );
    }

    #[test]
    fn verify_modes_are_accepted_as_require() {
        for mode in ["verify-full", "verify-ca"] {
            let url = format!("postgres://u:p@localhost/app?sslmode={mode}");
            assert_eq!(ssl_mode(&url), SslMode::Require, "{mode}");
        }
    }
}
