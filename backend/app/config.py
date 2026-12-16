from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "postgresql://yatriq:yatriq_dev_password@localhost:5432/yatriq_db"
    app_name: str = "YATRIQ Railway Intelligence API"
    app_version: str = "0.1.0"

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
