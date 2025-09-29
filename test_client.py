import requests

url = "http://127.0.0.1:5000/simulate"
payload = {
    "species": "Acacia auriculiformis",
    "n_trees": 100,
    "years": 10,
    "model": "linear"
}

response = requests.post(url, json=payload)

print("Status Code:", response.status_code)
print("Response JSON:", response.json())
