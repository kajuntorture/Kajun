#!/usr/bin/env python3
"""
Backend API Testing for AwoKen AI Features
Tests all new AI feature endpoints as requested in the review.
"""

import requests
import json
import sys
from datetime import datetime

# Configuration
BASE_URL = "https://ultimate-ai-suite-3.preview.emergentagent.com/api"
HEADERS = {"Content-Type": "application/json"}

class TestResults:
    def __init__(self):
        self.passed = 0
        self.failed = 0
        self.results = []
    
    def add_result(self, test_name, passed, details=""):
        self.results.append({
            "test": test_name,
            "passed": passed,
            "details": details,
            "timestamp": datetime.now().isoformat()
        })
        if passed:
            self.passed += 1
        else:
            self.failed += 1
    
    def print_summary(self):
        print(f"\n{'='*60}")
        print(f"TEST SUMMARY")
        print(f"{'='*60}")
        print(f"✅ PASSED: {self.passed}")
        print(f"❌ FAILED: {self.failed}")
        print(f"TOTAL: {self.passed + self.failed}")
        print(f"SUCCESS RATE: {(self.passed/(self.passed + self.failed)*100):.1f}%")
        
        if self.failed > 0:
            print(f"\n{'='*60}")
            print("FAILED TESTS:")
            print(f"{'='*60}")
            for result in self.results:
                if not result["passed"]:
                    print(f"❌ {result['test']}: {result['details']}")

def test_api_endpoint(method, endpoint, data=None, headers=None, expected_status=200, test_name=""):
    """Generic API testing function"""
    url = f"{BASE_URL}{endpoint}"
    test_headers = HEADERS.copy()
    if headers:
        test_headers.update(headers)
    
    try:
        if method.upper() == "GET":
            response = requests.get(url, headers=test_headers, timeout=30)
        elif method.upper() == "POST":
            response = requests.post(url, json=data, headers=test_headers, timeout=30)
        elif method.upper() == "PUT":
            response = requests.put(url, json=data, headers=test_headers, timeout=30)
        elif method.upper() == "DELETE":
            response = requests.delete(url, headers=test_headers, timeout=30)
        else:
            return False, f"Unsupported method: {method}"
        
        print(f"🔍 {test_name}")
        print(f"   URL: {url}")
        print(f"   Status: {response.status_code}")
        
        if response.status_code == expected_status:
            try:
                response_data = response.json()
                print(f"   ✅ SUCCESS: {json.dumps(response_data, indent=2)[:200]}...")
                return True, response_data
            except:
                print(f"   ✅ SUCCESS: {response.text[:200]}...")
                return True, response.text
        else:
            try:
                error_data = response.json()
                print(f"   ❌ FAILED: Expected {expected_status}, got {response.status_code}")
                print(f"   Error: {json.dumps(error_data, indent=2)}")
                return False, f"Status {response.status_code}: {error_data}"
            except:
                print(f"   ❌ FAILED: Expected {expected_status}, got {response.status_code}")
                print(f"   Error: {response.text}")
                return False, f"Status {response.status_code}: {response.text}"
                
    except requests.exceptions.RequestException as e:
        print(f"   ❌ NETWORK ERROR: {str(e)}")
        return False, f"Network error: {str(e)}"

def main():
    results = TestResults()
    
    print("🚀 Starting AwoKen AI Features Backend Testing")
    print(f"Base URL: {BASE_URL}")
    print(f"Timestamp: {datetime.now().isoformat()}")
    print("="*60)
    
    # Test 1: Health Check
    success, data = test_api_endpoint("GET", "/health", test_name="Health Check")
    results.add_result("Health Check", success, str(data) if not success else "")
    
    # Test 2: Login as basic tier user (test@example.com)
    login_data = {
        "email": "test@example.com",
        "password": "password123"
    }
    success, data = test_api_endpoint("POST", "/auth/login", login_data, test_name="Login Basic Tier User")
    
    if not success:
        print("❌ CRITICAL: Cannot login - creating test user first")
        # Try to register the user first
        register_data = {
            "email": "test@example.com",
            "password": "password123",
            "name": "Test User"
        }
        reg_success, reg_data = test_api_endpoint("POST", "/auth/register", register_data, test_name="Register Test User")
        if reg_success:
            token = reg_data.get("access_token")
            user_tier = reg_data.get("user", {}).get("subscription_tier", "free")
            print(f"✅ User registered successfully. Tier: {user_tier}")
            
            # If user is free tier, we need to upgrade to basic for testing
            if user_tier == "free":
                print("⚠️  User is free tier, need to upgrade to basic for full testing")
                # For testing purposes, let's manually update the subscription
                # This would normally be done through payment flow
        else:
            results.add_result("Login Basic Tier User", False, "Could not login or register user")
            print("❌ CRITICAL: Cannot proceed without authentication")
            results.print_summary()
            return
    else:
        token = data.get("access_token")
        user_tier = data.get("user", {}).get("subscription_tier", "unknown")
        print(f"✅ Login successful. User tier: {user_tier}")
    
    results.add_result("Login Basic Tier User", success, str(data) if not success else f"Tier: {user_tier}")
    
    # Set up authorization header
    auth_headers = {"Authorization": f"Bearer {token}"}
    
    # Test 3: GET /api/ai/modes - Get available AI modes
    success, data = test_api_endpoint("GET", "/ai/modes", headers=auth_headers, test_name="Get AI Modes")
    results.add_result("Get AI Modes", success, str(data) if not success else f"Found {len(data.get('modes', []))} modes")
    
    # Test 4: POST /api/ai/summarize - Text summarization (available for all tiers)
    summarize_data = {
        "text": "Artificial intelligence (AI) is intelligence demonstrated by machines, in contrast to the natural intelligence displayed by humans and animals. Leading AI textbooks define the field as the study of 'intelligent agents': any device that perceives its environment and takes actions that maximize its chance of successfully achieving its goals. Colloquially, the term 'artificial intelligence' is often used to describe machines that mimic 'cognitive' functions that humans associate with the human mind, such as 'learning' and 'problem solving'. As machines become increasingly capable, tasks considered to require 'intelligence' are often removed from the definition of AI, a phenomenon known as the AI effect."
    }
    success, data = test_api_endpoint("POST", "/ai/summarize", summarize_data, headers=auth_headers, test_name="Text Summarization")
    results.add_result("Text Summarization", success, str(data) if not success else f"Summary length: {data.get('summary_length', 0)}")
    
    # Test 5: POST /api/ai/code-generate - Code generation (Basic/Pro only)
    code_data = {
        "prompt": "Create a Python function to sort a list of numbers in ascending order",
        "language": "python",
        "model": "gpt-5.2"
    }
    success, data = test_api_endpoint("POST", "/ai/code-generate", code_data, headers=auth_headers, test_name="Code Generation")
    if success:
        code_length = len(data.get("code", ""))
        results.add_result("Code Generation", success, f"Generated {code_length} chars of code")
    else:
        results.add_result("Code Generation", success, str(data))
    
    # Test 6: POST /api/ai/translate - Translation (Basic/Pro only)
    translate_data = {
        "text": "Hello world, how are you today?",
        "target_language": "Spanish"
    }
    success, data = test_api_endpoint("POST", "/ai/translate", translate_data, headers=auth_headers, test_name="Text Translation")
    results.add_result("Text Translation", success, str(data) if not success else f"Translated to {data.get('target_language')}")
    
    # Test 7: POST /api/payments/checkout - Stripe checkout
    checkout_data = {
        "tier": "pro",
        "origin_url": "https://example.com"
    }
    success, data = test_api_endpoint("POST", "/payments/checkout", checkout_data, headers=auth_headers, test_name="Stripe Checkout")
    if success:
        has_url = "url" in data and "session_id" in data
        results.add_result("Stripe Checkout", success, f"URL and session_id present: {has_url}")
    else:
        results.add_result("Stripe Checkout", success, str(data))
    
    # Test 8: Create a free tier user for restriction testing
    print("\n" + "="*60)
    print("TESTING TIER RESTRICTIONS WITH FREE USER")
    print("="*60)
    
    free_user_data = {
        "email": "freeuser@example.com",
        "password": "password123",
        "name": "Free User"
    }
    success, data = test_api_endpoint("POST", "/auth/register", free_user_data, test_name="Register Free User")
    
    if success:
        free_token = data.get("access_token")
        free_auth_headers = {"Authorization": f"Bearer {free_token}"}
        
        # Test 9: Try code generation with free user (should get 403)
        success, data = test_api_endpoint("POST", "/ai/code-generate", code_data, headers=free_auth_headers, 
                                        expected_status=403, test_name="Code Generation (Free User - Should Fail)")
        results.add_result("Free User Code Generation Restriction", success, "Correctly blocked" if success else str(data))
        
        # Test 10: Try translation with free user (should get 403)
        success, data = test_api_endpoint("POST", "/ai/translate", translate_data, headers=free_auth_headers, 
                                        expected_status=403, test_name="Translation (Free User - Should Fail)")
        results.add_result("Free User Translation Restriction", success, "Correctly blocked" if success else str(data))
        
        # Test 11: Try summarization with free user (should work)
        success, data = test_api_endpoint("POST", "/ai/summarize", summarize_data, headers=free_auth_headers, 
                                        test_name="Summarization (Free User - Should Work)")
        results.add_result("Free User Summarization Access", success, str(data) if not success else "Works correctly")
        
    else:
        results.add_result("Register Free User", False, str(data))
        print("⚠️  Could not create free user for restriction testing")
    
    # Test 12: Test additional endpoints for completeness
    print("\n" + "="*60)
    print("ADDITIONAL API TESTS")
    print("="*60)
    
    # Test get current user
    success, data = test_api_endpoint("GET", "/auth/me", headers=auth_headers, test_name="Get Current User")
    results.add_result("Get Current User", success, str(data) if not success else f"User: {data.get('name')}")
    
    # Test get subscription tiers
    success, data = test_api_endpoint("GET", "/subscription/tiers", test_name="Get Subscription Tiers")
    results.add_result("Get Subscription Tiers", success, str(data) if not success else f"Found {len(data.get('tiers', []))} tiers")
    
    # Test get available models
    success, data = test_api_endpoint("GET", "/models", headers=auth_headers, test_name="Get Available Models")
    results.add_result("Get Available Models", success, str(data) if not success else f"Found {len(data.get('models', []))} models")
    
    # Print final results
    results.print_summary()
    
    # Return exit code based on results
    if results.failed > 0:
        print(f"\n⚠️  {results.failed} tests failed. Check the details above.")
        return 1
    else:
        print(f"\n🎉 All {results.passed} tests passed successfully!")
        return 0

if __name__ == "__main__":
    exit_code = main()
    sys.exit(exit_code)