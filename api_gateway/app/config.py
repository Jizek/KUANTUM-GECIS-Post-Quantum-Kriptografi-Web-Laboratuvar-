from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    SOCKET_PATH: str = "/tmp/pqc_engine.sock"
    USE_MOCK_ENGINE: bool = True
    API_HOST: str = "0.0.0.0"
    API_PORT: int = 8000

    model_config = {"env_prefix": "", "case_sensitive": True}


settings = Settings()
