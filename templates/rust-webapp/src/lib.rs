//! HTTP API. Layout (a new endpoint adds its handler, then one line in a route table):
//! `routes/<feature>_routes.rs` route tables only, `handlers/<feature>_handler.rs` extract, call, respond,
//! `models/{requests,responses}/` serde and `ToSchema` types, `state.rs` shared clients, `app.rs` router and
//! middleware, `api_docs.rs` the `OpenAPI` document.

pub mod api_docs;
pub mod app;
pub mod error;
pub mod handlers;
pub mod models;
pub mod routes;
pub mod settings;
pub mod state;
pub mod tls;
