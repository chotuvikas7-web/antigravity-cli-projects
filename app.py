import os
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)

# In-memory cache for updates
_cache = {
    "data": None,
    "timestamp": None
}

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def parse_release_notes():
    """Fetches and parses the BigQuery release notes XML feed."""
    try:
        response = requests.get(FEED_URL, timeout=15)
        response.raise_for_status()
    except Exception as e:
        # Return empty list or raise so the caller handles it
        raise RuntimeError(f"Failed to fetch RSS feed: {str(e)}")

    try:
        root = ET.fromstring(response.content)
    except Exception as e:
        raise RuntimeError(f"Failed to parse XML: {str(e)}")

    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    entries = root.findall('atom:entry', ns)
    
    updates = []
    
    for entry in entries:
        date_str = entry.find('atom:title', ns).text
        updated_str = entry.find('atom:updated', ns).text
        link_elem = entry.find('atom:link', ns)
        link_url = link_elem.attrib.get('href', '') if link_elem is not None else ''
        
        content_elem = entry.find('atom:content', ns)
        if content_elem is None or not content_elem.text:
            continue
            
        soup = BeautifulSoup(content_elem.text, 'html.parser')
        
        current_category = "General"
        current_html_blocks = []
        
        # Helper to append parsed update block
        def append_block(category, blocks):
            if not blocks:
                return
            block_html = "".join(str(b) for b in blocks)
            block_soup = BeautifulSoup(block_html, 'html.parser')
            block_text = block_soup.get_text().strip()
            
            # Generate a stable unique ID based on date and text hash
            import hashlib
            hash_id = hashlib.md5(f"{date_str}-{category}-{block_text[:50]}".encode('utf-8')).hexdigest()
            
            updates.append({
                "id": hash_id,
                "date": date_str,
                "updated": updated_str,
                "link": link_url,
                "category": category,
                "html": block_html,
                "text": block_text
            })

        for child in soup.contents:
            if child.name == 'h3':
                append_block(current_category, current_html_blocks)
                current_html_blocks = []
                current_category = child.get_text().strip()
            elif child.name in ['p', 'ul', 'ol', 'pre', 'div', 'blockquote']:
                current_html_blocks.append(child)
            elif isinstance(child, str) and child.strip():
                current_html_blocks.append(child)
                
        # Append the last block
        append_block(current_category, current_html_blocks)
        
    return updates

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/updates')
def get_updates():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    
    if force_refresh or _cache["data"] is None:
        try:
            updates = parse_release_notes()
            _cache["data"] = updates
        except Exception as e:
            # If we have cached data, fall back to it but notify error
            if _cache["data"] is not None:
                return jsonify({
                    "updates": _cache["data"],
                    "error": str(e),
                    "warning": "Showing cached data due to fetch error."
                }), 200
            return jsonify({"error": str(e)}), 500
            
    return jsonify({"updates": _cache["data"]})

if __name__ == '__main__':
    # Run the application
    app.run(debug=True, host='127.0.0.1', port=5000)
