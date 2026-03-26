from fastapi import FastAPI, APIRouter, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timedelta
import jwt
import bcrypt
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# JWT Configuration
JWT_SECRET = os.environ.get('JWT_SECRET', 'emergent-clone-secret')
JWT_ALGORITHM = "HS256"
JWT_EXPIRATION_HOURS = 24 * 7  # 7 days

# LLM API Key
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

# Security
security = HTTPBearer()

# Create the main app
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ==================== Models ====================

class UserCreate(BaseModel):
    email: EmailStr
    password: str
    name: str

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    subscription_tier: str
    messages_today: int
    created_at: datetime

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse

class PersonaCreate(BaseModel):
    name: str
    system_prompt: str
    model_preference: Optional[str] = "gpt-5.2"
    avatar_color: Optional[str] = "#6366f1"

class PersonaResponse(BaseModel):
    id: str
    user_id: str
    name: str
    system_prompt: str
    model_preference: str
    avatar_color: str
    created_at: datetime

class ConversationCreate(BaseModel):
    title: Optional[str] = "New Chat"
    model: Optional[str] = "gpt-5.2"
    persona_id: Optional[str] = None

class ConversationResponse(BaseModel):
    id: str
    user_id: str
    title: str
    model: str
    persona_id: Optional[str]
    last_message: Optional[str]
    created_at: datetime
    updated_at: datetime

class MessageCreate(BaseModel):
    content: str
    model: Optional[str] = "gpt-5.2"

class MessageResponse(BaseModel):
    id: str
    conversation_id: str
    role: str
    content: str
    model: str
    created_at: datetime

class ChatRequest(BaseModel):
    conversation_id: str
    content: str
    model: Optional[str] = "gpt-5.2"
    persona_id: Optional[str] = None

class ChatResponse(BaseModel):
    user_message: MessageResponse
    assistant_message: MessageResponse

class SubscriptionUpdate(BaseModel):
    tier: str  # "free", "basic", "pro"

# Subscription limits
SUBSCRIPTION_LIMITS = {
    "free": {"messages_per_day": 10, "personas": 1, "models": ["gpt-5.2"]},
    "basic": {"messages_per_day": 100, "personas": 5, "models": ["gpt-5.2", "claude-sonnet-4-5-20250929", "gemini-2.5-flash"]},
    "pro": {"messages_per_day": -1, "personas": -1, "models": ["gpt-5.2", "claude-sonnet-4-5-20250929", "gemini-2.5-flash", "gpt-5.1", "claude-4-sonnet-20250514", "gemini-2.5-pro"]}
}

# Model configurations
MODEL_CONFIGS = {
    "gpt-5.2": {"provider": "openai", "name": "GPT-5.2", "tier": "free"},
    "gpt-5.1": {"provider": "openai", "name": "GPT-5.1", "tier": "pro"},
    "claude-sonnet-4-5-20250929": {"provider": "anthropic", "name": "Claude Sonnet 4.5", "tier": "basic"},
    "claude-4-sonnet-20250514": {"provider": "anthropic", "name": "Claude 4 Sonnet", "tier": "pro"},
    "gemini-2.5-flash": {"provider": "gemini", "name": "Gemini 2.5 Flash", "tier": "basic"},
    "gemini-2.5-pro": {"provider": "gemini", "name": "Gemini 2.5 Pro", "tier": "pro"},
}

# ==================== Auth Helpers ====================

def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')

def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))

def create_token(user_id: str) -> str:
    payload = {
        "user_id": user_id,
        "exp": datetime.utcnow() + timedelta(hours=JWT_EXPIRATION_HOURS)
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)

def decode_token(token: str) -> dict:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    payload = decode_token(credentials.credentials)
    user = await db.users.find_one({"id": payload["user_id"]})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user

# ==================== Auth Endpoints ====================

@api_router.post("/auth/register", response_model=TokenResponse)
async def register(user_data: UserCreate):
    # Check if email exists
    existing = await db.users.find_one({"email": user_data.email})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    # Create user
    user_id = str(uuid.uuid4())
    user = {
        "id": user_id,
        "email": user_data.email,
        "password_hash": hash_password(user_data.password),
        "name": user_data.name,
        "subscription_tier": "free",
        "messages_today": 0,
        "last_message_date": datetime.utcnow().date().isoformat(),
        "created_at": datetime.utcnow()
    }
    await db.users.insert_one(user)
    
    # Create default persona
    default_persona = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "name": "Default Assistant",
        "system_prompt": "You are a helpful, friendly AI assistant. Be concise and helpful.",
        "model_preference": "gpt-5.2",
        "avatar_color": "#6366f1",
        "created_at": datetime.utcnow()
    }
    await db.personas.insert_one(default_persona)
    
    token = create_token(user_id)
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=user_id,
            email=user["email"],
            name=user["name"],
            subscription_tier=user["subscription_tier"],
            messages_today=user["messages_today"],
            created_at=user["created_at"]
        )
    )

@api_router.post("/auth/login", response_model=TokenResponse)
async def login(login_data: UserLogin):
    user = await db.users.find_one({"email": login_data.email})
    if not user or not verify_password(login_data.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    
    token = create_token(user["id"])
    return TokenResponse(
        access_token=token,
        user=UserResponse(
            id=user["id"],
            email=user["email"],
            name=user["name"],
            subscription_tier=user["subscription_tier"],
            messages_today=user.get("messages_today", 0),
            created_at=user["created_at"]
        )
    )

@api_router.get("/auth/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    return UserResponse(
        id=user["id"],
        email=user["email"],
        name=user["name"],
        subscription_tier=user["subscription_tier"],
        messages_today=user.get("messages_today", 0),
        created_at=user["created_at"]
    )

# ==================== Persona Endpoints ====================

@api_router.post("/personas", response_model=PersonaResponse)
async def create_persona(persona_data: PersonaCreate, user: dict = Depends(get_current_user)):
    # Check persona limit
    limits = SUBSCRIPTION_LIMITS[user["subscription_tier"]]
    if limits["personas"] != -1:
        count = await db.personas.count_documents({"user_id": user["id"]})
        if count >= limits["personas"]:
            raise HTTPException(status_code=403, detail=f"Persona limit reached for {user['subscription_tier']} tier")
    
    persona = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "name": persona_data.name,
        "system_prompt": persona_data.system_prompt,
        "model_preference": persona_data.model_preference,
        "avatar_color": persona_data.avatar_color,
        "created_at": datetime.utcnow()
    }
    await db.personas.insert_one(persona)
    return PersonaResponse(**persona)

@api_router.get("/personas", response_model=List[PersonaResponse])
async def get_personas(user: dict = Depends(get_current_user)):
    personas = await db.personas.find({"user_id": user["id"]}).to_list(100)
    return [PersonaResponse(**p) for p in personas]

@api_router.delete("/personas/{persona_id}")
async def delete_persona(persona_id: str, user: dict = Depends(get_current_user)):
    result = await db.personas.delete_one({"id": persona_id, "user_id": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Persona not found")
    return {"message": "Persona deleted"}

# ==================== Conversation Endpoints ====================

@api_router.post("/conversations", response_model=ConversationResponse)
async def create_conversation(conv_data: ConversationCreate, user: dict = Depends(get_current_user)):
    now = datetime.utcnow()
    conversation = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "title": conv_data.title,
        "model": conv_data.model,
        "persona_id": conv_data.persona_id,
        "last_message": None,
        "created_at": now,
        "updated_at": now
    }
    await db.conversations.insert_one(conversation)
    return ConversationResponse(**conversation)

@api_router.get("/conversations", response_model=List[ConversationResponse])
async def get_conversations(user: dict = Depends(get_current_user)):
    conversations = await db.conversations.find({"user_id": user["id"]}).sort("updated_at", -1).to_list(100)
    return [ConversationResponse(**c) for c in conversations]

@api_router.get("/conversations/{conversation_id}", response_model=ConversationResponse)
async def get_conversation(conversation_id: str, user: dict = Depends(get_current_user)):
    conversation = await db.conversations.find_one({"id": conversation_id, "user_id": user["id"]})
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return ConversationResponse(**conversation)

@api_router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str, user: dict = Depends(get_current_user)):
    result = await db.conversations.delete_one({"id": conversation_id, "user_id": user["id"]})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found")
    # Delete all messages in conversation
    await db.messages.delete_many({"conversation_id": conversation_id})
    return {"message": "Conversation deleted"}

# ==================== Message Endpoints ====================

@api_router.get("/conversations/{conversation_id}/messages", response_model=List[MessageResponse])
async def get_messages(conversation_id: str, user: dict = Depends(get_current_user)):
    # Verify ownership
    conversation = await db.conversations.find_one({"id": conversation_id, "user_id": user["id"]})
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    messages = await db.messages.find({"conversation_id": conversation_id}).sort("created_at", 1).to_list(1000)
    return [MessageResponse(**m) for m in messages]

# ==================== Chat Endpoint ====================

@api_router.post("/chat", response_model=ChatResponse)
async def chat(chat_request: ChatRequest, user: dict = Depends(get_current_user)):
    # Check message limit
    today = datetime.utcnow().date().isoformat()
    if user.get("last_message_date") != today:
        await db.users.update_one(
            {"id": user["id"]},
            {"$set": {"messages_today": 0, "last_message_date": today}}
        )
        user["messages_today"] = 0
    
    limits = SUBSCRIPTION_LIMITS[user["subscription_tier"]]
    if limits["messages_per_day"] != -1 and user.get("messages_today", 0) >= limits["messages_per_day"]:
        raise HTTPException(status_code=403, detail=f"Daily message limit reached. Upgrade to send more messages.")
    
    # Check model access
    model = chat_request.model or "gpt-5.2"
    if model not in limits["models"]:
        raise HTTPException(status_code=403, detail=f"Model {model} not available in {user['subscription_tier']} tier")
    
    # Verify conversation ownership
    conversation = await db.conversations.find_one({"id": chat_request.conversation_id, "user_id": user["id"]})
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    
    # Get persona system prompt
    system_message = "You are a helpful AI assistant."
    if chat_request.persona_id:
        persona = await db.personas.find_one({"id": chat_request.persona_id, "user_id": user["id"]})
        if persona:
            system_message = persona["system_prompt"]
    
    # Save user message
    now = datetime.utcnow()
    user_message = {
        "id": str(uuid.uuid4()),
        "conversation_id": chat_request.conversation_id,
        "role": "user",
        "content": chat_request.content,
        "model": model,
        "created_at": now
    }
    await db.messages.insert_one(user_message)
    
    # Get conversation history for context
    history = await db.messages.find({"conversation_id": chat_request.conversation_id}).sort("created_at", 1).to_list(50)
    
    # Build context messages
    model_config = MODEL_CONFIGS.get(model, {"provider": "openai"})
    
    try:
        # Initialize LLM chat
        chat_instance = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"{user['id']}_{chat_request.conversation_id}",
            system_message=system_message
        ).with_model(model_config["provider"], model)
        
        # Send message and get response
        llm_message = UserMessage(text=chat_request.content)
        response_text = await chat_instance.send_message(llm_message)
        
    except Exception as e:
        logger.error(f"LLM error: {str(e)}")
        response_text = f"I apologize, but I encountered an error processing your request. Please try again."
    
    # Save assistant message
    assistant_message = {
        "id": str(uuid.uuid4()),
        "conversation_id": chat_request.conversation_id,
        "role": "assistant",
        "content": response_text,
        "model": model,
        "created_at": datetime.utcnow()
    }
    await db.messages.insert_one(assistant_message)
    
    # Update conversation
    await db.conversations.update_one(
        {"id": chat_request.conversation_id},
        {
            "$set": {
                "last_message": chat_request.content[:100],
                "updated_at": datetime.utcnow(),
                "model": model
            }
        }
    )
    
    # Update user message count
    await db.users.update_one(
        {"id": user["id"]},
        {"$inc": {"messages_today": 1}}
    )
    
    return ChatResponse(
        user_message=MessageResponse(**user_message),
        assistant_message=MessageResponse(**assistant_message)
    )

# ==================== Subscription Endpoints ====================

@api_router.post("/subscription/update")
async def update_subscription(sub_data: SubscriptionUpdate, user: dict = Depends(get_current_user)):
    if sub_data.tier not in ["free", "basic", "pro"]:
        raise HTTPException(status_code=400, detail="Invalid subscription tier")
    
    await db.users.update_one(
        {"id": user["id"]},
        {"$set": {"subscription_tier": sub_data.tier}}
    )
    return {"message": f"Subscription updated to {sub_data.tier}"}

@api_router.get("/subscription/tiers")
async def get_subscription_tiers():
    return {
        "tiers": [
            {
                "id": "free",
                "name": "Free",
                "price": 0,
                "features": ["10 messages/day", "GPT-5.2 model", "1 custom persona", "Basic chat history"]
            },
            {
                "id": "basic",
                "name": "Basic",
                "price": 4.99,
                "features": ["100 messages/day", "GPT + Claude + Gemini", "5 custom personas", "Full chat history", "Priority support"]
            },
            {
                "id": "pro",
                "name": "Pro",
                "price": 9.99,
                "features": ["Unlimited messages", "All premium models", "Unlimited personas", "API access", "24/7 support"]
            }
        ]
    }

@api_router.get("/models")
async def get_available_models(user: dict = Depends(get_current_user)):
    limits = SUBSCRIPTION_LIMITS[user["subscription_tier"]]
    available_models = []
    for model_id, config in MODEL_CONFIGS.items():
        available_models.append({
            "id": model_id,
            "name": config["name"],
            "provider": config["provider"],
            "available": model_id in limits["models"],
            "tier_required": config["tier"]
        })
    return {"models": available_models}

# ==================== Health Check ====================

@api_router.get("/")
async def root():
    return {"message": "AI Chat API v1.0", "status": "running"}

@api_router.get("/health")
async def health_check():
    return {"status": "healthy", "timestamp": datetime.utcnow().isoformat()}

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
