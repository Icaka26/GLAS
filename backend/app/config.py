from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    gemini_api_key: str = ""
    gemini_model: str = "gemini-3.5-flash-lite"
    database_url: str = ""
    redis_url: str = "redis://localhost:6379/0"
    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    supabase_storage_bucket: str = "report-photos"
    local_upload_dir: str = "uploads"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = ""
    smtp_use_tls: bool = True
    sms_api_url: str = ""
    sms_api_token: str = ""
    sms_sender: str = "GLAS"
    auth_password_max_failures: int = 3
    auth_password_lockout_seconds: int = 900
    auth_password_ip_max_requests: int = 30
    auth_password_ip_window_seconds: int = 300
    nominatim_user_agent: str = "GLAS/1.0"
    cors_origins: str = "http://localhost:8081,http://localhost:19006"
    ai_vision_daily_quota: int = 500
    ai_vision_per_ip_window_seconds: int = 600
    ai_vision_per_ip_max_requests: int = 5
    email_per_ip_max_requests: int = 3
    email_per_ip_window_seconds: int = 3600
    enable_test_delivery: bool = False
    legal_review_complete: bool = False

    @property
    def allowed_origins(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
