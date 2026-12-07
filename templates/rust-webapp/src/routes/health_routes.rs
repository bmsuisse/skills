use utoipa_axum::router::OpenApiRouter;
use utoipa_axum::routes;

use crate::handlers::health_handler;
use crate::state::AppState;

pub fn routes() -> OpenApiRouter<AppState> {
    OpenApiRouter::new().routes(routes!(health_handler::health))
}
