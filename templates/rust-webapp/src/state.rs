//! `AppState`: every client the handlers share, and how it is built.

use std::time::Duration;

use bb8::Pool;
use bb8_postgres::PostgresConnectionManager;
use tokio_postgres_rustls::MakeRustlsConnect;

use crate::tls::{self, TlsError};

pub type DbPool = Pool<PostgresConnectionManager<MakeRustlsConnect>>;

#[derive(Debug, thiserror::Error)]
pub enum ConnectError {
    #[error("DATABASE_URL: {0}")]
    Url(#[from] tokio_postgres::Error),
    #[error("TLS setup: {0}")]
    Tls(#[from] TlsError),
}

/// bb8 reports a failed connection attempt to its error sink and only ever tells callers "timed out"; without
/// this sink the real cause (wrong password, TLS handshake, unknown CA, ...) would never be logged.
#[derive(Debug, Clone, Copy)]
struct LogConnectionErrors;

impl bb8::ErrorSink<tokio_postgres::Error> for LogConnectionErrors {
    fn sink(&self, error: tokio_postgres::Error) {
        tracing::warn!(?error, "cannot connect to the database");
    }

    fn boxed_clone(&self) -> Box<dyn bb8::ErrorSink<tokio_postgres::Error>> {
        Box::new(*self)
    }
}

#[derive(Clone)]
pub struct AppState {
    pub db: DbPool,
}

impl AppState {
    /// A pool that opens no connection until the first request: the server starts without a database, and
    /// `/health` then answers 503 until it is reachable. TLS follows the URL's `sslmode`, see [`tls`].
    ///
    /// # Errors
    /// The database URL is not a valid Postgres connection string, or the TLS roots cannot be set up.
    pub fn connect_lazy(
        database_url: &str,
        connection_timeout: Duration,
    ) -> Result<Self, ConnectError> {
        let manager =
            PostgresConnectionManager::new(tls::parse_config(database_url)?, tls::connector()?);
        let db = Pool::builder()
            .connection_timeout(connection_timeout)
            .error_sink(Box::new(LogConnectionErrors))
            .build_unchecked(manager);
        Ok(Self { db })
    }
}
