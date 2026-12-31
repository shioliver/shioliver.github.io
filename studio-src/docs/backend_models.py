"""
川村 AR Studio · 后端数据模型参考（Pydantic v2）
与前端 src/types/scene.ts、src/types/api.ts 一一对应，可直接放进 FastAPI 项目使用。
建议存储：scenes 表 = id, slug(unique), owner_id, draft JSONB, published JSONB, published_version, updated_at
         assets 存对象存储/本地 /media，events 表用于统计。
"""
from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

Lang = Literal["zh", "en", "fr", "pt", "ar"]


class LangText(BaseModel):
    zh: str | None = None
    en: str | None = None
    fr: str | None = None
    pt: str | None = None
    ar: str | None = None


class Asset(BaseModel):
    id: str
    name: str
    src: str
    w: int
    h: int
    hash: str
    size: int | None = None


class ObjectAnim(BaseModel):
    enter: Literal["none", "fade", "pop", "rise", "drop", "spin", "unfold"] = "pop"
    delay: float = 0
    duration: float = 0.6
    loop: Literal["none", "bob", "spin", "pulse", "sway"] = "none"
    speed: float = 1
    amp: float = 1


class ObjectClick(BaseModel):
    action: Literal["none", "card", "narrate", "show", "hide", "toggle", "link"] = "none"
    card: str = ""
    spot: str = ""
    targets: list[str] = []
    url: str = ""


class SceneObject(BaseModel):
    id: str
    name: str
    type: Literal["image", "label"]
    asset: str = ""
    text: LangText = LangText()
    icon: str = ""
    color: str = ""
    position: tuple[float, float, float]
    rotation: tuple[float, float, float]
    scale: tuple[float, float, float]
    opacity: float = 1
    visible: bool = True
    billboard: bool = False
    list: bool = True
    anim: ObjectAnim = ObjectAnim()
    click: ObjectClick = ObjectClick()


class Spot(BaseModel):
    id: str
    icon: str = "📍"
    color: str = "#1f6bff"
    name: LangText
    text: LangText
    tag: str | None = None


class SceneSettings(BaseModel):
    name: str
    printWidth: float = 0.6


class SceneTarget(BaseModel):
    asset: str
    mindUrl: str = ""
    mindHash: str = ""


class Narration(BaseModel):
    intro: str = ""
    spots: list[Spot] = []


class Scene(BaseModel):
    id: str
    slug: str
    schemaVersion: Literal[1] = 1
    settings: SceneSettings
    assets: dict[str, Asset]
    target: SceneTarget
    narration: Narration
    objects: list[SceneObject]
    status: Literal["draft", "published"] = "draft"
    updatedAt: datetime
    publishedAt: datetime | None = None
    publishedVersion: int = 0


class SceneSummary(BaseModel):
    id: str
    slug: str
    name: str
    thumbnail: str
    status: Literal["draft", "published"]
    updatedAt: datetime
    publishedAt: datetime | None
    publishedVersion: int
    objectCount: int


class User(BaseModel):
    id: str
    name: str
    role: Literal["admin", "editor"]


class LoginRequest(BaseModel):
    username: str
    password: str


class LoginResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: User


class CreateSceneRequest(BaseModel):
    name: str
    slug: str | None = None


class PublishResult(BaseModel):
    id: str
    slug: str
    version: int
    publishedAt: datetime


class TargetUploadResult(BaseModel):
    mindUrl: str
    mindHash: str


class AnalyticsEvent(BaseModel):
    sceneId: str
    type: Literal["open", "scan_success", "narration_play", "card_open", "lang_change"]
    lang: Lang
    spotId: str | None = None


class DailyPoint(BaseModel):
    date: str
    scans: int
    plays: int


class TopSpot(BaseModel):
    spotId: str
    plays: int


class SceneStats(BaseModel):
    range: Literal["7d", "30d"]
    scans: int
    scanSuccessRate: float = Field(ge=0, le=1)
    visitors: int
    plays: int
    avgDwellSec: int
    daily: list[DailyPoint]
    byLang: dict[Lang, int]
    topSpots: list[TopSpot]
