//! `AppState`: every client the handlers share, and how it is built.

use std::time::Duration;

use bb8::Pool;
use bb8_postgres::PostgresConnectionManager;
use tokio_postgres::NoTls;

pub type DbPool = Pool<PostgresConnectionManager<NoTls>>;

#[derive(Clone)]
pub struct AppState {
    pub db: DbPool,
}

impl AppState {
    /// A pool that opens no connection until the first request: the server starts without a database, and
    /// `/health` then answers 503 until it is reachable. For TLS (Azure Postgres) swap `NoTls` for a
    /// `tokio-postgres-rustls` connector.
    ///
    /// # Errors
    /// The database URL is not a valid Postgres connection string.
    pub fn connect_lazy(
        database_url: &str,
        connection_timeout: Duration,
    ) -> Result<Self, tokio_postgres::Error> {
        let manager = PostgresConnectionManager::new_from_stringlike(database_url, NoTls)?;
        let db = Pool::builder()
            .connection_timeout(connection_timeout)
            .build_unchecked(manager);
        Ok(Self { db })
    }
}
