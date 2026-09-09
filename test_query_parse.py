import urllib.request
import json

queries = [
    'summarize this image',
    'what is in this image',
    'what type of terrain is this',
    'how many buildings are there',
    'is there water here',
    'give me complete summary of image',
    'tell me about this place',
    'Paris',
    'Tokyo'
]

for q in queries:
    req = urllib.request.Request(
        'http://localhost:8000/query/parse',
        data=json.dumps({'text': q}).encode(),
        headers={'Content-Type': 'application/json'}
    )
    with urllib.request.urlopen(req) as res:
        data = json.loads(res.read().decode())
        print(f"{q:35} -> intent: {data.get('intent')} conf: {data.get('confidence')} label: {data.get('intent_label')}")
