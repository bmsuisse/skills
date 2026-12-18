//! The router and its middleware stack.

use std::env;
use std::path::Path;

use axum::Router;
use axum::routing::get;
use tower_http::cors::{AllowHeaders, AllowMethods, CorsLayer};
use tower_http::services::{ServeDir, ServeFile};
use tower_http::trace::TraceLayer;

use crate::api_docs::api;
use crate::settings::Settings;
use crate::state::AppState;

/// The complete application: API, `/openapi.json`, CORS, request tracing and, when `frontend/dist` exists
/// or the preview build selected by `FRONTEND_DIST` exists, the built frontend.
pub fn router(state: AppState, settings: &Settings) -> Router {
    // Behind a reverse proxy, redirect the bare VITE_BASE_PATH prefix to its trailing-slash URL.
    // Strip the prefix before forwarding requests to Axum so API and static routes match.
    let (router, openapi) = api();
    // The generated client sends cookies (`credentials: "include"`), which browsers only accept from an
    // explicit origin list with mirrored (not wildcard) methods and headers.
    let cors = CorsLayer::new()
        .allow_origin(settings.cors_origins.clone())
        .allow_methods(AllowMethods::mirror_request())
        .allow_headers(AllowHeaders::mirror_request())
        .allow_credentials(true);
    let router = router
        .route(
            "/openapi.json",
            get(move || async move { axum::Json(openapi) }),
        )
        .layer(cors)
        .layer(TraceLayer::new_for_http())
        .with_state(state);

    let dist_name = env::var("FRONTEND_DIST").unwrap_or_else(|_| "dist".into());
    let dist = Path::new("frontend").join(dist_name);
    if dist.is_dir() {
        // Registered last: the API routes above always match first.
        router.fallback_service(
            ServeDir::new(&dist).fallback(ServeFile::new(dist.join("index.html"))),
        )
    } else {
        router
    }
}
