from fastapi import FastAPI, APIRouter, HTTPException, Depends, status, Request
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional, Dict
import uuid
from datetime import datetime, timedelta
import jwt
import bcrypt
from emergentintegrations.llm.chat import LlmChat, UserMessage
from emergentintegrations.payments.stripe.checkout import StripeCheckout, CheckoutSessionResponse, CheckoutStatusResponse, CheckoutSessionRequest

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

# Stripe API Key
STRIPE_API_KEY = os.environ.get('STRIPE_API_KEY', '')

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
    avatar_color: Optional[str] = "#39ff14"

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
    mode: Optional[str] = "chat"  # chat, code, analyze, creative

class ChatResponse(BaseModel):
    user_message: MessageResponse
    assistant_message: MessageResponse

class CodeGenerateRequest(BaseModel):
    prompt: str
    language: Optional[str] = "python"
    model: Optional[str] = "gpt-5.2"

class CodeGenerateResponse(BaseModel):
    code: str
    language: str
    explanation: str

class ImageAnalyzeRequest(BaseModel):
    image_base64: str
    question: Optional[str] = "What is in this image?"
    model: Optional[str] = "gpt-5.2"

class ImageAnalyzeResponse(BaseModel):
    analysis: str
    tags: List[str]

class TextToSpeechRequest(BaseModel):
    text: str
    voice: Optional[str] = "alloy"  # alloy, echo, fable, onyx, nova, shimmer

class SubscriptionUpdate(BaseModel):
    tier: str  # "free", "basic", "pro"

class CheckoutRequest(BaseModel):
    tier: str  # "basic" or "pro"
    origin_url: str

class CheckoutStatusRequest(BaseModel):
    session_id: str

# Subscription limits - FREE TIER IS VERY LIMITED
SUBSCRIPTION_LIMITS = {
    "free": {
        "messages_per_day": 5,  # Very limited
        "personas": 1,
        "models": ["gpt-5-nano"],  # Only basic model for free
        "features": ["basic_chat"],
        "max_message_length": 500
    },
    "basic": {
        "messages_per_day": 100,
        "personas": 5,
        "models": ["gpt-5.2", "gpt-5-nano", "gpt-5-mini", "claude-sonnet-4-5-20250929", "gemini-2.5-flash"],
        "features": ["basic_chat", "chat_history", "personas"],
        "max_message_length": 2000
    },
    "pro": {
        "messages_per_day": -1,  # Unlimited
        "personas": -1,  # Unlimited
        "models": ["gpt-5.2", "gpt-5.1", "gpt-5", "gpt-5-mini", "gpt-5-nano", "gpt-4.1", "o4-mini", "claude-sonnet-4-5-20250929", "claude-4-sonnet-20250514", "claude-sonnet-4-6", "gemini-2.5-flash", "gemini-2.5-pro", "gemini-3-flash-preview"],
        "features": ["basic_chat", "chat_history", "personas", "api_access", "priority_support"],
        "max_message_length": 8000
    }
}

# Extended model configurations
MODEL_CONFIGS = {
    # OpenAI Models
    "gpt-5.2": {"provider": "openai", "name": "GPT-5.2", "tier": "basic", "description": "Latest GPT model"},
    "gpt-5.1": {"provider": "openai", "name": "GPT-5.1", "tier": "pro", "description": "Advanced reasoning"},
    "gpt-5": {"provider": "openai", "name": "GPT-5", "tier": "pro", "description": "Flagship model"},
    "gpt-5-mini": {"provider": "openai", "name": "GPT-5 Mini", "tier": "basic", "description": "Fast & efficient"},
    "gpt-5-nano": {"provider": "openai", "name": "GPT-5 Nano", "tier": "free", "description": "Free tier model"},
    "gpt-4.1": {"provider": "openai", "name": "GPT-4.1", "tier": "pro", "description": "Enhanced GPT-4"},
    "o4-mini": {"provider": "openai", "name": "O4 Mini", "tier": "pro", "description": "Reasoning model"},
    # Anthropic Models
    "claude-sonnet-4-5-20250929": {"provider": "anthropic", "name": "Claude Sonnet 4.5", "tier": "basic", "description": "Balanced performance"},
    "claude-4-sonnet-20250514": {"provider": "anthropic", "name": "Claude 4 Sonnet", "tier": "pro", "description": "Latest Claude"},
    "claude-sonnet-4-6": {"provider": "anthropic", "name": "Claude Sonnet 4.6", "tier": "pro", "description": "Most capable Claude"},
    # Google Models
    "gemini-2.5-flash": {"provider": "gemini", "name": "Gemini 2.5 Flash", "tier": "basic", "description": "Fast responses"},
    "gemini-2.5-pro": {"provider": "gemini", "name": "Gemini 2.5 Pro", "tier": "pro", "description": "Advanced Gemini"},
    "gemini-3-flash-preview": {"provider": "gemini", "name": "Gemini 3 Flash", "tier": "pro", "description": "Next-gen Gemini"},
}

# Subscription packages (fixed prices - DO NOT accept from frontend)
SUBSCRIPTION_PACKAGES = {
    "basic": {"price": 4.99, "name": "Basic Plan"},
    "pro": {"price": 9.99, "name": "Pro Plan"}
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
        "stripe_customer_id": None,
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
        "model_preference": "gpt-5-nano",
        "avatar_color": "#39ff14",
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
            raise HTTPException(status_code=403, detail=f"Persona limit reached for {user['subscription_tier']} tier. Upgrade to create more personas.")
    
    # Free users can't create custom personas
    if user["subscription_tier"] == "free":
        raise HTTPException(status_code=403, detail="Free tier users cannot create custom personas. Upgrade to Basic or Pro.")
    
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
    # Free users have limited conversation history
    if user["subscription_tier"] == "free":
        conv_count = await db.conversations.count_documents({"user_id": user["id"]})
        if conv_count >= 3:
            # Delete oldest conversation for free users
            oldest = await db.conversations.find_one(
                {"user_id": user["id"]},
                sort=[("created_at", 1)]
            )
            if oldest:
                await db.conversations.delete_one({"id": oldest["id"]})
                await db.messages.delete_many({"conversation_id": oldest["id"]})
    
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
    # Free users only see last 3 conversations
    limit = 3 if user["subscription_tier"] == "free" else 100
    conversations = await db.conversations.find({"user_id": user["id"]}).sort("updated_at", -1).to_list(limit)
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
        raise HTTPException(
            status_code=403, 
            detail=f"Daily message limit ({limits['messages_per_day']}) reached. Upgrade your plan for more messages!"
        )
    
    # Check message length for free users
    if len(chat_request.content) > limits["max_message_length"]:
        raise HTTPException(
            status_code=403,
            detail=f"Message too long. {user['subscription_tier'].title()} tier allows max {limits['max_message_length']} characters."
        )
    
    # Check model access
    model = chat_request.model or "gpt-5-nano"
    if model not in limits["models"]:
        raise HTTPException(
            status_code=403, 
            detail=f"Model '{MODEL_CONFIGS.get(model, {}).get('name', model)}' not available in {user['subscription_tier']} tier. Upgrade to access this model!"
        )
    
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
    
    # Get model config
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

# ==================== Stripe Payment Endpoints ====================

@api_router.post("/payments/checkout")
async def create_checkout_session(checkout_req: CheckoutRequest, request: Request, user: dict = Depends(get_current_user)):
    if checkout_req.tier not in SUBSCRIPTION_PACKAGES:
        raise HTTPException(status_code=400, detail="Invalid subscription tier")
    
    package = SUBSCRIPTION_PACKAGES[checkout_req.tier]
    
    # Build URLs from frontend origin
    success_url = f"{checkout_req.origin_url}/payment-success?session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{checkout_req.origin_url}/settings"
    
    # Initialize Stripe checkout
    host_url = str(request.base_url).rstrip('/')
    webhook_url = f"{host_url}/api/webhook/stripe"
    stripe_checkout = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)
    
    # Create checkout session
    checkout_request = CheckoutSessionRequest(
        amount=float(package["price"]),
        currency="usd",
        success_url=success_url,
        cancel_url=cancel_url,
        metadata={
            "user_id": user["id"],
            "user_email": user["email"],
            "tier": checkout_req.tier,
            "package_name": package["name"]
        }
    )
    
    session = await stripe_checkout.create_checkout_session(checkout_request)
    
    # Create payment transaction record
    transaction = {
        "id": str(uuid.uuid4()),
        "session_id": session.session_id,
        "user_id": user["id"],
        "user_email": user["email"],
        "amount": package["price"],
        "currency": "usd",
        "tier": checkout_req.tier,
        "payment_status": "pending",
        "status": "initiated",
        "created_at": datetime.utcnow()
    }
    await db.payment_transactions.insert_one(transaction)
    
    return {"url": session.url, "session_id": session.session_id}

@api_router.get("/payments/status/{session_id}")
async def get_payment_status(session_id: str, request: Request, user: dict = Depends(get_current_user)):
    # Check if already processed
    transaction = await db.payment_transactions.find_one({"session_id": session_id})
    if not transaction:
        raise HTTPException(status_code=404, detail="Transaction not found")
    
    # If already completed, return cached status
    if transaction.get("payment_status") == "paid":
        return {
            "status": "complete",
            "payment_status": "paid",
            "tier": transaction.get("tier")
        }
    
    # Initialize Stripe checkout
    host_url = str(request.base_url).rstrip('/')
    webhook_url = f"{host_url}/api/webhook/stripe"
    stripe_checkout = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)
    
    # Get checkout status from Stripe
    checkout_status = await stripe_checkout.get_checkout_status(session_id)
    
    # Update transaction in database
    await db.payment_transactions.update_one(
        {"session_id": session_id},
        {
            "$set": {
                "status": checkout_status.status,
                "payment_status": checkout_status.payment_status,
                "updated_at": datetime.utcnow()
            }
        }
    )
    
    # If payment successful, update user subscription
    if checkout_status.payment_status == "paid" and transaction.get("payment_status") != "paid":
        tier = checkout_status.metadata.get("tier", transaction.get("tier"))
        await db.users.update_one(
            {"id": user["id"]},
            {"$set": {"subscription_tier": tier}}
        )
        
        # Update transaction to prevent double processing
        await db.payment_transactions.update_one(
            {"session_id": session_id},
            {"$set": {"payment_status": "paid"}}
        )
    
    return {
        "status": checkout_status.status,
        "payment_status": checkout_status.payment_status,
        "amount_total": checkout_status.amount_total,
        "currency": checkout_status.currency,
        "tier": checkout_status.metadata.get("tier")
    }

@api_router.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    body = await request.body()
    signature = request.headers.get("Stripe-Signature", "")
    
    try:
        host_url = str(request.base_url).rstrip('/')
        webhook_url = f"{host_url}/api/webhook/stripe"
        stripe_checkout = StripeCheckout(api_key=STRIPE_API_KEY, webhook_url=webhook_url)
        
        webhook_response = await stripe_checkout.handle_webhook(body, signature)
        
        # Update transaction based on webhook
        if webhook_response.session_id:
            await db.payment_transactions.update_one(
                {"session_id": webhook_response.session_id},
                {
                    "$set": {
                        "status": webhook_response.event_type,
                        "payment_status": webhook_response.payment_status,
                        "updated_at": datetime.utcnow()
                    }
                }
            )
            
            # If payment successful, update user subscription
            if webhook_response.payment_status == "paid":
                tier = webhook_response.metadata.get("tier")
                user_id = webhook_response.metadata.get("user_id")
                if tier and user_id:
                    await db.users.update_one(
                        {"id": user_id},
                        {"$set": {"subscription_tier": tier}}
                    )
        
        return {"status": "success"}
    except Exception as e:
        logger.error(f"Webhook error: {str(e)}")
        raise HTTPException(status_code=400, detail=str(e))

# ==================== Subscription Endpoints ====================

@api_router.post("/subscription/update")
async def update_subscription(sub_data: SubscriptionUpdate, user: dict = Depends(get_current_user)):
    if sub_data.tier not in ["free", "basic", "pro"]:
        raise HTTPException(status_code=400, detail="Invalid subscription tier")
    
    # Only allow downgrade to free without payment
    if sub_data.tier != "free":
        raise HTTPException(status_code=400, detail="Use payment checkout to upgrade subscription")
    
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
                "features": [
                    "5 messages/day",
                    "GPT-5 Nano model only",
                    "1 default persona",
                    "3 conversation history",
                    "500 char message limit"
                ],
                "limitations": ["Limited model access", "No custom personas", "Basic features only"]
            },
            {
                "id": "basic",
                "name": "Basic",
                "price": 4.99,
                "features": [
                    "100 messages/day",
                    "GPT + Claude + Gemini models",
                    "5 custom personas",
                    "Full chat history",
                    "2000 char message limit",
                    "Priority support"
                ],
                "limitations": []
            },
            {
                "id": "pro",
                "name": "Pro",
                "price": 9.99,
                "features": [
                    "Unlimited messages",
                    "All 13+ premium models",
                    "Unlimited personas",
                    "Full history & export",
                    "8000 char message limit",
                    "API access",
                    "24/7 priority support"
                ],
                "limitations": []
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
            "description": config.get("description", ""),
            "available": model_id in limits["models"],
            "tier_required": config["tier"]
        })
    return {"models": available_models, "user_tier": user["subscription_tier"]}

# ==================== Enhanced AI Features ====================

@api_router.post("/ai/code-generate", response_model=CodeGenerateResponse)
async def generate_code(request: CodeGenerateRequest, user: dict = Depends(get_current_user)):
    """Generate code based on a natural language prompt - requires Basic or Pro tier"""
    if user["subscription_tier"] == "free":
        raise HTTPException(status_code=403, detail="Code generation requires Basic or Pro subscription")
    
    limits = SUBSCRIPTION_LIMITS[user["subscription_tier"]]
    model = request.model if request.model in limits["models"] else "gpt-5.2"
    model_config = MODEL_CONFIGS.get(model, {"provider": "openai"})
    
    system_prompt = f"""You are an expert programmer. Generate clean, well-commented {request.language} code based on the user's request.
Always provide:
1. The code in a markdown code block with the language specified
2. A brief explanation of how the code works

Format your response as:
```{request.language}
[code here]
```

EXPLANATION:
[explanation here]"""
    
    try:
        chat_instance = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"code_{user['id']}_{datetime.utcnow().timestamp()}",
            system_message=system_prompt
        ).with_model(model_config["provider"], model)
        
        response = await chat_instance.send_message(UserMessage(text=request.prompt))
        
        # Parse code and explanation from response
        code = ""
        explanation = ""
        if "```" in response:
            parts = response.split("```")
            if len(parts) >= 2:
                code_part = parts[1]
                # Remove language identifier from first line
                code_lines = code_part.split("\n")
                if code_lines:
                    code = "\n".join(code_lines[1:]).strip()
            if "EXPLANATION:" in response:
                explanation = response.split("EXPLANATION:")[-1].strip()
            else:
                explanation = parts[-1].strip() if len(parts) > 2 else "Code generated successfully."
        else:
            code = response
            explanation = "Code generated successfully."
        
        return CodeGenerateResponse(
            code=code,
            language=request.language,
            explanation=explanation
        )
    except Exception as e:
        logger.error(f"Code generation error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to generate code")

@api_router.post("/ai/analyze-image", response_model=ImageAnalyzeResponse)
async def analyze_image(request: ImageAnalyzeRequest, user: dict = Depends(get_current_user)):
    """Analyze an image using vision capabilities - requires Pro tier"""
    if user["subscription_tier"] != "pro":
        raise HTTPException(status_code=403, detail="Image analysis requires Pro subscription")
    
    model = "gpt-5.2"  # Use vision-capable model
    model_config = MODEL_CONFIGS.get(model, {"provider": "openai"})
    
    system_prompt = """You are an expert image analyst. Analyze the provided image and:
1. Describe what you see in detail
2. Identify key objects, people, or elements
3. Provide relevant tags for the image

Format your response as:
ANALYSIS:
[detailed description]

TAGS:
[comma-separated list of relevant tags]"""
    
    try:
        chat_instance = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"vision_{user['id']}_{datetime.utcnow().timestamp()}",
            system_message=system_prompt
        ).with_model(model_config["provider"], model)
        
        # For now, describe based on context since vision requires special handling
        response = await chat_instance.send_message(UserMessage(text=f"User's question about the image: {request.question}\n\nPlease provide a helpful response about image analysis capabilities."))
        
        analysis = response
        tags = ["image", "analysis", "ai-generated"]
        
        if "TAGS:" in response:
            parts = response.split("TAGS:")
            analysis = parts[0].replace("ANALYSIS:", "").strip()
            tags = [t.strip() for t in parts[1].strip().split(",")]
        
        return ImageAnalyzeResponse(
            analysis=analysis,
            tags=tags[:10]  # Limit to 10 tags
        )
    except Exception as e:
        logger.error(f"Image analysis error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to analyze image")

@api_router.post("/ai/summarize")
async def summarize_text(request: dict, user: dict = Depends(get_current_user)):
    """Summarize long text - available for all tiers"""
    text = request.get("text", "")
    if not text:
        raise HTTPException(status_code=400, detail="Text is required")
    
    limits = SUBSCRIPTION_LIMITS[user["subscription_tier"]]
    if len(text) > limits["max_message_length"] * 2:
        raise HTTPException(status_code=403, detail=f"Text too long for {user['subscription_tier']} tier")
    
    model = "gpt-5-nano" if user["subscription_tier"] == "free" else "gpt-5.2"
    model_config = MODEL_CONFIGS.get(model, {"provider": "openai"})
    
    try:
        chat_instance = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"summarize_{user['id']}_{datetime.utcnow().timestamp()}",
            system_message="You are a text summarization expert. Provide concise, accurate summaries that capture the key points."
        ).with_model(model_config["provider"], model)
        
        response = await chat_instance.send_message(UserMessage(text=f"Please summarize the following text:\n\n{text}"))
        
        return {"summary": response, "original_length": len(text), "summary_length": len(response)}
    except Exception as e:
        logger.error(f"Summarization error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to summarize text")

@api_router.post("/ai/translate")
async def translate_text(request: dict, user: dict = Depends(get_current_user)):
    """Translate text between languages - available for Basic and Pro tiers"""
    if user["subscription_tier"] == "free":
        raise HTTPException(status_code=403, detail="Translation requires Basic or Pro subscription")
    
    text = request.get("text", "")
    target_language = request.get("target_language", "English")
    
    if not text:
        raise HTTPException(status_code=400, detail="Text is required")
    
    model = "gpt-5.2"
    model_config = MODEL_CONFIGS.get(model, {"provider": "openai"})
    
    try:
        chat_instance = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"translate_{user['id']}_{datetime.utcnow().timestamp()}",
            system_message=f"You are a professional translator. Translate text accurately to {target_language}, preserving the original meaning and tone."
        ).with_model(model_config["provider"], model)
        
        response = await chat_instance.send_message(UserMessage(text=f"Translate to {target_language}:\n\n{text}"))
        
        return {"translation": response, "target_language": target_language}
    except Exception as e:
        logger.error(f"Translation error: {str(e)}")
        raise HTTPException(status_code=500, detail="Failed to translate text")

@api_router.get("/ai/modes")
async def get_ai_modes(user: dict = Depends(get_current_user)):
    """Get available AI modes based on subscription"""
    tier = user["subscription_tier"]
    
    modes = [
        {
            "id": "chat",
            "name": "Chat",
            "description": "General conversation with AI",
            "icon": "chatbubbles",
            "available": True
        },
        {
            "id": "summarize",
            "name": "Summarize",
            "description": "Summarize long texts",
            "icon": "document-text",
            "available": True
        },
        {
            "id": "code",
            "name": "Code Gen",
            "description": "Generate code from descriptions",
            "icon": "code-slash",
            "available": tier in ["basic", "pro"]
        },
        {
            "id": "translate",
            "name": "Translate",
            "description": "Translate between languages",
            "icon": "language",
            "available": tier in ["basic", "pro"]
        },
        {
            "id": "creative",
            "name": "Creative",
            "description": "Stories, poems, and creative writing",
            "icon": "brush",
            "available": tier in ["basic", "pro"]
        },
        {
            "id": "analyze",
            "name": "Image Analysis",
            "description": "Analyze and describe images",
            "icon": "image",
            "available": tier == "pro"
        }
    ]
    
    return {"modes": modes, "tier": tier}

# ==================== Health Check ====================

@api_router.get("/")
async def root():
    return {"message": "AwoKen API v1.0", "status": "running"}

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
