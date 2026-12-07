use axum::Json;
use axum::extract::State;

use crate::error::{ApiError, ErrorResponse};
use crate::models::responses::HealthResponse;
use crate::state::AppState;

/// Liveness plus a database round trip.
#[utoipa::path(
    get,
    path = "/health",
    operation_id = "health",
    responses(
        (status = 200, description = "The service and its database are up", body = HealthResponse),
        (status = 503, description = "The database does not answer", body = ErrorResponse),
    )
)]
pub async fn health(State(state): State<AppState>) -> Result<Json<HealthResponse>, ApiError> {
    let connection = state.db.get().await?;
    let one: i32 = connection.query_one("SELECT 1", &[]).await?.get(0);
    Ok(Json(HealthResponse {
        status: "ok".into(),
        db: one == 1,
    }))
}
