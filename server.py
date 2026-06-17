import http.server
import socketserver
import urllib.request
import json

PORT = 8080

class WeatherProxyHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        # Route live map request strings directed to our local proxy path
        if self.path == '/api/rainfall':
            try:
                # 1. Setup the precise API connection configuration parameters
                # Directly targets the official v2 production real-time endpoint
                url = 'https://api-open.data.gov.sg/v2/real-time/api/rainfall'
                
                # Add optional fallback authentication headers if your API token is set
                # Note: Leave 'x-api-key' blank if your endpoint profile is public
                headers = {
                    'User-Agent': 'Mozilla/5.0',
                    'x-api-key': '' 
                }
                
                req = urllib.request.Request(url, headers=headers)
                
                # 2. Extract and decode the active stream network response 
                with urllib.request.urlopen(req) as response:
                    raw_bytes = response.read().decode('utf-8')
                    api_json = json.loads(raw_bytes)
                
                # 3. Construct a clean data footprint map to feed app.js requirements
                legacy_formatted_data = {
                    "code": 0,
                    "data": {
                        "readingUnit": api_json.get("data", {}).get("metadata", {}).get("readingUnit", "mm"),
                        "stations": [],
                        "readings": []
                    }
                }
                
                # Convert station array parameters from modern v2 into legacy tags
                api_stations = api_json.get("data", {}).get("metadata", {}).get("stations", [])
                for s in api_stations:
                    legacy_formatted_data["data"]["stations"].append({
                        "id": s.get("id"),
                        "name": s.get("name"),
                        "labelLocation": {
                            "latitude": s.get("location", {}).get("latitude"),
                            "longitude": s.get("location", {}).get("longitude")
                        }
                    })
                
                # Isolate the newest available chronological snapshot entry block
                api_readings_records = api_json.get("data", {}).get("readings", [])
                if api_readings_records:
                    # Target the newest chronological timestamp block at the end of the array
                    latest_block = api_readings_records[-1]
                    
                    legacy_formatted_data["data"]["readings"].append({
                        "timestamp": latest_block.get("timestamp"),
                        "data": [
                            {"stationId": r.get("stationId"), "value": r.get("value", 0)}
                            for r in latest_block.get("data", [])
                        ]
                    })
                
                # 4. Transmit processed payload data downstream 
                processed_bytes = json.dumps(legacy_formatted_data).encode('utf-8')
                
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.send_header('Access-Control-Allow-Origin', '*')
                self.end_headers()
                self.wfile.write(processed_bytes)
                return
                
            except Exception as e:
                # Provide a defensive error trace fallback if the API drops offline
                self.send_response(500)
                self.end_headers()
                error_msg = f"Proxy error encountered: {str(e)}"
                self.wfile.write(error_msg.encode())
                return

        # Fallback to serving index.html, app.js, and styles.css locally
        return super().do_GET()

# Prevent socket lock errors when cycling the python application thread manually
socketserver.TCPServer.allow_reuse_address = True

with socketserver.TCPServer(("", PORT), WeatherProxyHandler) as httpd:
    print(f"Proxy server securely running on port {PORT}")
    httpd.serve_forever()
