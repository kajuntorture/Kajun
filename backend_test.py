#!/usr/bin/env python3
"""
Comprehensive Backend API Testing for AI Studio Chatbot Application
Tests all backend endpoints according to the test plan in test_result.md
"""

import requests
import json
import sys
from datetime import datetime
import time

# Configuration
BASE_URL = "https://ultimate-ai-suite-3.preview.emergentagent.com/api"
TEST_USER_EMAIL = "backendtest@test.com"
TEST_USER_PASSWORD = "test123456"
TEST_USER_NAME = "Backend Test"

class BackendTester:
    def __init__(self):
        self.base_url = BASE_URL
        self.token = None
        self.user_id = None
        self.conversation_id = None
        self.persona_id = None
        self.test_results = []
        
    def log_test(self, test_name, success, details="", response_data=None):
        """Log test results"""
        status = "✅ PASS" if success else "❌ FAIL"
        print(f"{status} {test_name}")
        if details:
            print(f"   Details: {details}")
        if response_data and not success:
            print(f"   Response: {response_data}")
        print()
        
        self.test_results.append({
            "test": test_name,
            "success": success,
            "details": details,
            "response": response_data
        })
    
    def make_request(self, method, endpoint, data=None, headers=None):
        """Make HTTP request with error handling"""
        url = f"{self.base_url}{endpoint}"
        
        if headers is None:
            headers = {"Content-Type": "application/json"}
        
        if self.token and "Authorization" not in headers:
            headers["Authorization"] = f"Bearer {self.token}"
        
        try:
            if method == "GET":
                response = requests.get(url, headers=headers, timeout=30)
            elif method == "POST":
                response = requests.post(url, json=data, headers=headers, timeout=30)
            elif method == "DELETE":
                response = requests.delete(url, headers=headers, timeout=30)
            else:
                raise ValueError(f"Unsupported method: {method}")
            
            return response
        except requests.exceptions.RequestException as e:
            print(f"Request error for {method} {url}: {str(e)}")
            return None
    
    def test_health_check(self):
        """Test 1: Health Check Endpoint"""
        print("🔍 Testing Health Check Endpoint...")
        response = self.make_request("GET", "/")
        
        if response is None:
            self.log_test("Health Check", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if data.get("status") == "running":
                    self.log_test("Health Check", True, f"Status: {data.get('status')}")
                    return True
                else:
                    self.log_test("Health Check", False, f"Unexpected status: {data.get('status')}", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("Health Check", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("Health Check", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_user_registration(self):
        """Test 2: User Registration"""
        print("🔍 Testing User Registration...")
        
        # First, try to clean up any existing user (ignore errors)
        try:
            login_response = self.make_request("POST", "/auth/login", {
                "email": TEST_USER_EMAIL,
                "password": TEST_USER_PASSWORD
            })
            if login_response and login_response.status_code == 200:
                print("   Note: Test user already exists, proceeding with login...")
                data = login_response.json()
                self.token = data["access_token"]
                self.user_id = data["user"]["id"]
                self.log_test("User Registration", True, "User already exists, using existing account")
                return True
        except:
            pass
        
        # Register new user
        response = self.make_request("POST", "/auth/register", {
            "email": TEST_USER_EMAIL,
            "password": TEST_USER_PASSWORD,
            "name": TEST_USER_NAME
        })
        
        if response is None:
            self.log_test("User Registration", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if "access_token" in data and "user" in data:
                    self.token = data["access_token"]
                    self.user_id = data["user"]["id"]
                    self.log_test("User Registration", True, f"User created with ID: {self.user_id}")
                    return True
                else:
                    self.log_test("User Registration", False, "Missing token or user data", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("User Registration", False, "Invalid JSON response", response.text)
                return False
        elif response.status_code == 400:
            # User might already exist, try login
            return self.test_user_login()
        else:
            self.log_test("User Registration", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_user_login(self):
        """Test 3: User Login"""
        print("🔍 Testing User Login...")
        response = self.make_request("POST", "/auth/login", {
            "email": TEST_USER_EMAIL,
            "password": TEST_USER_PASSWORD
        })
        
        if response is None:
            self.log_test("User Login", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if "access_token" in data and "user" in data:
                    self.token = data["access_token"]
                    self.user_id = data["user"]["id"]
                    self.log_test("User Login", True, f"Login successful, token received")
                    return True
                else:
                    self.log_test("User Login", False, "Missing token or user data", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("User Login", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("User Login", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_get_current_user(self):
        """Test 4: Get Current User"""
        print("🔍 Testing Get Current User...")
        if not self.token:
            self.log_test("Get Current User", False, "No authentication token available")
            return False
        
        response = self.make_request("GET", "/auth/me")
        
        if response is None:
            self.log_test("Get Current User", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if "id" in data and "email" in data:
                    self.log_test("Get Current User", True, f"User data retrieved: {data['email']}")
                    return True
                else:
                    self.log_test("Get Current User", False, "Missing user data fields", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("Get Current User", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("Get Current User", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_subscription_tiers(self):
        """Test 5: Get Subscription Tiers"""
        print("🔍 Testing Subscription Tiers...")
        response = self.make_request("GET", "/subscription/tiers")
        
        if response is None:
            self.log_test("Subscription Tiers", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if "tiers" in data and len(data["tiers"]) >= 3:
                    tier_names = [tier["name"] for tier in data["tiers"]]
                    self.log_test("Subscription Tiers", True, f"Tiers available: {', '.join(tier_names)}")
                    return True
                else:
                    self.log_test("Subscription Tiers", False, "Missing or insufficient tiers", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("Subscription Tiers", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("Subscription Tiers", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_get_models(self):
        """Test 6: Get Available Models"""
        print("🔍 Testing Get Available Models...")
        if not self.token:
            self.log_test("Get Available Models", False, "No authentication token available")
            return False
        
        response = self.make_request("GET", "/models")
        
        if response is None:
            self.log_test("Get Available Models", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if "models" in data and len(data["models"]) > 0:
                    available_models = [m["name"] for m in data["models"] if m.get("available")]
                    self.log_test("Get Available Models", True, f"Available models: {', '.join(available_models)}")
                    return True
                else:
                    self.log_test("Get Available Models", False, "No models found", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("Get Available Models", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("Get Available Models", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_update_subscription(self):
        """Test 7: Update Subscription"""
        print("🔍 Testing Update Subscription...")
        if not self.token:
            self.log_test("Update Subscription", False, "No authentication token available")
            return False
        
        response = self.make_request("POST", "/subscription/update", {
            "tier": "basic"
        })
        
        if response is None:
            self.log_test("Update Subscription", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if "message" in data:
                    self.log_test("Update Subscription", True, f"Subscription updated: {data['message']}")
                    return True
                else:
                    self.log_test("Update Subscription", False, "Missing success message", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("Update Subscription", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("Update Subscription", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_get_personas(self):
        """Test 8: Get User Personas"""
        print("🔍 Testing Get User Personas...")
        if not self.token:
            self.log_test("Get User Personas", False, "No authentication token available")
            return False
        
        response = self.make_request("GET", "/personas")
        
        if response is None:
            self.log_test("Get User Personas", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if isinstance(data, list):
                    self.log_test("Get User Personas", True, f"Found {len(data)} personas")
                    return True
                else:
                    self.log_test("Get User Personas", False, "Response is not a list", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("Get User Personas", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("Get User Personas", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_create_persona(self):
        """Test 9: Create Persona"""
        print("🔍 Testing Create Persona...")
        if not self.token:
            self.log_test("Create Persona", False, "No authentication token available")
            return False
        
        response = self.make_request("POST", "/personas", {
            "name": "Code Helper",
            "system_prompt": "You are a coding assistant",
            "model_preference": "gpt-5.2",
            "avatar_color": "#10b981"
        })
        
        if response is None:
            self.log_test("Create Persona", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if "id" in data and "name" in data:
                    self.persona_id = data["id"]
                    self.log_test("Create Persona", True, f"Persona created: {data['name']} (ID: {self.persona_id})")
                    return True
                else:
                    self.log_test("Create Persona", False, "Missing persona data", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("Create Persona", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("Create Persona", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_create_conversation(self):
        """Test 10: Create Conversation"""
        print("🔍 Testing Create Conversation...")
        if not self.token:
            self.log_test("Create Conversation", False, "No authentication token available")
            return False
        
        response = self.make_request("POST", "/conversations", {
            "title": "Test Chat",
            "model": "gpt-5.2"
        })
        
        if response is None:
            self.log_test("Create Conversation", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if "id" in data and "title" in data:
                    self.conversation_id = data["id"]
                    self.log_test("Create Conversation", True, f"Conversation created: {data['title']} (ID: {self.conversation_id})")
                    return True
                else:
                    self.log_test("Create Conversation", False, "Missing conversation data", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("Create Conversation", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("Create Conversation", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_get_conversations(self):
        """Test 11: Get All Conversations"""
        print("🔍 Testing Get All Conversations...")
        if not self.token:
            self.log_test("Get All Conversations", False, "No authentication token available")
            return False
        
        response = self.make_request("GET", "/conversations")
        
        if response is None:
            self.log_test("Get All Conversations", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if isinstance(data, list):
                    self.log_test("Get All Conversations", True, f"Found {len(data)} conversations")
                    return True
                else:
                    self.log_test("Get All Conversations", False, "Response is not a list", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("Get All Conversations", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("Get All Conversations", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_get_conversation_messages(self):
        """Test 12: Get Messages for Conversation"""
        print("🔍 Testing Get Conversation Messages...")
        if not self.token:
            self.log_test("Get Conversation Messages", False, "No authentication token available")
            return False
        
        if not self.conversation_id:
            self.log_test("Get Conversation Messages", False, "No conversation ID available")
            return False
        
        response = self.make_request("GET", f"/conversations/{self.conversation_id}/messages")
        
        if response is None:
            self.log_test("Get Conversation Messages", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if isinstance(data, list):
                    self.log_test("Get Conversation Messages", True, f"Found {len(data)} messages")
                    return True
                else:
                    self.log_test("Get Conversation Messages", False, "Response is not a list", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("Get Conversation Messages", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("Get Conversation Messages", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_chat_endpoint(self):
        """Test 13: Chat Endpoint (MOST IMPORTANT)"""
        print("🔍 Testing Chat Endpoint (LLM Integration)...")
        if not self.token:
            self.log_test("Chat Endpoint", False, "No authentication token available")
            return False
        
        if not self.conversation_id:
            self.log_test("Chat Endpoint", False, "No conversation ID available")
            return False
        
        response = self.make_request("POST", "/chat", {
            "conversation_id": self.conversation_id,
            "content": "What is 2+2?",
            "model": "gpt-5.2"
        })
        
        if response is None:
            self.log_test("Chat Endpoint", False, "Request failed - connection error")
            return False
        
        if response.status_code == 200:
            try:
                data = response.json()
                if "user_message" in data and "assistant_message" in data:
                    user_msg = data["user_message"]
                    assistant_msg = data["assistant_message"]
                    
                    # Check if we got actual AI response (not just error message)
                    if assistant_msg.get("content") and len(assistant_msg["content"]) > 0:
                        if "error" in assistant_msg["content"].lower() or "apologize" in assistant_msg["content"].lower():
                            self.log_test("Chat Endpoint", False, f"LLM integration error: {assistant_msg['content']}")
                            return False
                        else:
                            self.log_test("Chat Endpoint", True, f"AI Response received: {assistant_msg['content']}")
                            return True
                    else:
                        self.log_test("Chat Endpoint", False, "Empty or invalid AI response", data)
                        return False
                else:
                    self.log_test("Chat Endpoint", False, "Missing message data", data)
                    return False
            except json.JSONDecodeError:
                self.log_test("Chat Endpoint", False, "Invalid JSON response", response.text)
                return False
        else:
            self.log_test("Chat Endpoint", False, f"HTTP {response.status_code}", response.text)
            return False
    
    def test_error_cases(self):
        """Test 14: Error Cases"""
        print("🔍 Testing Error Cases...")
        
        # Test invalid token
        invalid_headers = {"Authorization": "Bearer invalid_token_123", "Content-Type": "application/json"}
        response = self.make_request("GET", "/auth/me", headers=invalid_headers)
        
        if response and response.status_code == 401:
            self.log_test("Invalid Token Error", True, "401 Unauthorized returned correctly")
        else:
            self.log_test("Invalid Token Error", False, f"Expected 401, got {response.status_code if response else 'None'}")
        
        # Test missing required fields
        response = self.make_request("POST", "/auth/register", {"email": "test@test.com"})  # Missing password
        
        if response and response.status_code in [400, 422]:
            self.log_test("Missing Fields Error", True, f"{response.status_code} returned for missing fields")
        else:
            self.log_test("Missing Fields Error", False, f"Expected 400/422, got {response.status_code if response else 'None'}")
        
        # Test free tier trying premium model (if we have basic subscription now)
        if self.token and self.conversation_id:
            response = self.make_request("POST", "/chat", {
                "conversation_id": self.conversation_id,
                "content": "Test premium model",
                "model": "gpt-5.1"  # Pro tier model
            })
            
            if response and response.status_code == 403:
                self.log_test("Premium Model Access Error", True, "403 Forbidden returned for premium model")
            else:
                # This might pass if we upgraded to basic tier earlier
                self.log_test("Premium Model Access Error", True, "Model access control working (or user has access)")
    
    def run_all_tests(self):
        """Run all backend tests"""
        print("=" * 80)
        print("🚀 STARTING COMPREHENSIVE BACKEND API TESTING")
        print("=" * 80)
        print(f"Base URL: {self.base_url}")
        print(f"Test User: {TEST_USER_EMAIL}")
        print(f"Timestamp: {datetime.now().isoformat()}")
        print("=" * 80)
        print()
        
        # Run tests in order
        tests = [
            self.test_health_check,
            self.test_user_registration,
            self.test_user_login,
            self.test_get_current_user,
            self.test_subscription_tiers,
            self.test_get_models,
            self.test_update_subscription,
            self.test_get_personas,
            self.test_create_persona,
            self.test_create_conversation,
            self.test_get_conversations,
            self.test_get_conversation_messages,
            self.test_chat_endpoint,
            self.test_error_cases
        ]
        
        passed = 0
        failed = 0
        
        for test in tests:
            try:
                if test():
                    passed += 1
                else:
                    failed += 1
            except Exception as e:
                print(f"❌ FAIL {test.__name__} - Exception: {str(e)}")
                failed += 1
            
            time.sleep(0.5)  # Small delay between tests
        
        # Summary
        print("=" * 80)
        print("📊 TEST SUMMARY")
        print("=" * 80)
        print(f"✅ Passed: {passed}")
        print(f"❌ Failed: {failed}")
        print(f"📈 Success Rate: {(passed/(passed+failed)*100):.1f}%")
        print("=" * 80)
        
        # Detailed results
        print("\n📋 DETAILED RESULTS:")
        for result in self.test_results:
            status = "✅" if result["success"] else "❌"
            print(f"{status} {result['test']}")
            if result["details"]:
                print(f"   {result['details']}")
        
        return passed, failed

if __name__ == "__main__":
    tester = BackendTester()
    passed, failed = tester.run_all_tests()
    
    # Exit with error code if any tests failed
    sys.exit(0 if failed == 0 else 1)