//! The API routes and their `OpenAPI` document, collected together so the document the frontend client is generated
//! from cannot drift from what is served. Add a feature by merging its route table here.

use axum::Router;
use utoipa::OpenApi;
use utoipa_axum::router::OpenApiRouter;

use crate::routes::health_routes;
use crate::state::AppState;

#[derive(OpenApi)]
#[openapi(info(
    title = "Backend API",
    version = "0.1.0",
    license(name = "Proprietary")
))]
struct ApiDoc;

pub fn api() -> (Router<AppState>, utoipa::openapi::OpenApi) {
    OpenApiRouter::with_openapi(ApiDoc::openapi())
        .merge(health_routes::routes())
        .split_for_parts()
}
