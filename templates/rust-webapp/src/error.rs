//! One error type for handlers; each variant maps to a status code and a JSON `{"detail": ...}` body.

use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Serialize;
use utoipa::ToSchema;

#[derive(Debug, thiserror::Error)]
pub enum ApiError {
    #[error("database unavailable: {0}")]
    DatabaseUnavailable(String),
}

#[derive(Serialize, ToSchema)]
pub struct ErrorResponse {
    detail: String,
}

impl From<bb8::RunError<tokio_postgres::Error>> for ApiError {
    fn from(error: bb8::RunError<tokio_postgres::Error>) -> Self {
        Self::DatabaseUnavailable(error.to_string())
    }
}

impl From<tokio_postgres::Error> for ApiError {
    fn from(error: tokio_postgres::Error) -> Self {
        Self::DatabaseUnavailable(error.to_string())
    }
}

impl IntoResponse for ApiError {
    fn into_response(self) -> Response {
        tracing::error!(error = %self, "request failed");
        let status = match self {
            Self::DatabaseUnavailable(_) => StatusCode::SERVICE_UNAVAILABLE,
        };
        (
            status,
            Json(ErrorResponse {
                detail: self.to_string(),
            }),
        )
            .into_response()
    }
}
