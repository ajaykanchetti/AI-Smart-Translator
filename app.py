import streamlit as st
import streamlit.components.v1 as components

# Set full width page configuration
st.set_page_config(
    page_title="AI Smart Translator",
    page_icon="🌍",
    layout="wide",
    initial_sidebar_state="collapsed"
)

# Hide default Streamlit padding, header, and footer for a seamless web app view
st.markdown("""
    <style>
        #MainMenu {visibility: hidden;}
        header {visibility: hidden;}
        footer {visibility: hidden;}
        .stApp {
            margin: 0;
            padding: 0;
        }
        .block-container {
            padding: 0rem !important;
            max-width: 100% !important;
        }
        iframe {
            border: none;
            width: 100%;
        }
    </style>
""", unsafe_allow_html=True)

# Read HTML, CSS, and JS files
with open("index.html", "r", encoding="utf-8") as f:
    html_content = f.read()

with open("style.css", "r", encoding="utf-8") as f:
    css_content = f.read()

with open("script.js", "r", encoding="utf-8") as f:
    js_content = f.read()

# Inject CSS and JS inlined into full HTML wrapper
full_html = f"""
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet">
    <style>
    {css_content}
    </style>
</head>
<body>
{html_content.split('<body>')[1].split('</body>')[0]}
<script>
{js_content}
</script>
</body>
</html>
"""

components.html(full_html, height=950, scrolling=True)
