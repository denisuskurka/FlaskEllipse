# File: app.py
# Description: Flask web application for ellipse annotation and image processing
# Author: Denis Kurka
# Year: 2025
# License: CC0

from flask import (
    Flask, render_template, request, jsonify,
    send_from_directory, redirect, url_for, session, abort
)
import os
import re
import base64
import hmac
from urllib.parse import unquote

from werkzeug.exceptions import HTTPException

# Configuration comes from the environment (e.g. a systemd EnvironmentFile), never from the repository.
#   FLASKELLIPSE_PASSWORD    shared login password (required)
#   FLASKELLIPSE_SECRET_KEY  random string that signs the session cookie (required)
#   FLASKELLIPSE_UPLOADS     folder with the images to label (default: ./uploads next to app.py)
#   FLASKELLIPSE_RESULTS     folder for the labels (default: ./results next to app.py)
BASE_DIR = os.path.dirname(os.path.abspath(__file__))

PASSWORD = os.environ.get("FLASKELLIPSE_PASSWORD", "")
SECRET_KEY = os.environ.get("FLASKELLIPSE_SECRET_KEY", "")
if not PASSWORD or not SECRET_KEY:
    raise RuntimeError("Set FLASKELLIPSE_PASSWORD and FLASKELLIPSE_SECRET_KEY in the environment.")

app = Flask(__name__)
app.secret_key = SECRET_KEY
app.config["MAX_CONTENT_LENGTH"] = 64 * 1024 * 1024  # one labeled image as base64 JSON
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

UPLOAD_FOLDER = os.environ.get("FLASKELLIPSE_UPLOADS", os.path.join(BASE_DIR, "uploads"))
RESULT_FOLDER = os.environ.get("FLASKELLIPSE_RESULTS", os.path.join(BASE_DIR, "results"))

# User ids become folder names: letters, digits, dot, dash, underscore only.
UID_RE = re.compile(r"^[A-Za-z0-9_.-]{1,64}$")

os.makedirs(UPLOAD_FOLDER, exist_ok=True)
os.makedirs(RESULT_FOLDER, exist_ok=True)

app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['RESULT_FOLDER'] = RESULT_FOLDER

PUBLIC_ENDPOINTS = {"login", "static", "odhlaseni"}


@app.before_request
def require_login():
    """Every page and API call except the login page needs a logged-in session."""
    if request.endpoint in PUBLIC_ENDPOINTS or session.get("prihlasen"):
        return None
    if request.method == "GET" and request.endpoint in {"elipse", "draw"}:
        return redirect(url_for("login"))
    return jsonify({'error': 'Not logged in'}), 401


def safe_uid(user_id):
    """Return the user id if it is a safe folder name, otherwise abort with 400."""
    if not user_id or not UID_RE.match(user_id) or user_id in {".", ".."}:
        abort(400, "Invalid username: use letters, digits, '.', '-' or '_' only.")
    return user_id


def safe_dataset_filename(filename):
    """Return the file name if it is an image in the upload folder, otherwise abort with 400."""
    name = unquote(filename or "")
    if not name or name != os.path.basename(name) or name in {".", ".."}:
        abort(400, "Invalid file name.")
    if not os.path.isfile(os.path.join(app.config['UPLOAD_FOLDER'], name)):
        abort(400, "Unknown image.")
    return name


@app.route("/", methods=["GET", "POST"])
def login():
    error = None
    if request.method == "POST":
        heslo = request.form.get("heslo", "")
        if hmac.compare_digest(heslo.encode(), PASSWORD.encode()):
            session["prihlasen"] = True  # Uložíme do session informaci o přihlášení
            return redirect(url_for("draw"))
        error = "Wrong password."
    return render_template("index.html", error=error)


@app.route("/elipse")
def elipse():
    if not session.get("prihlasen"):  # Kontrola, zda je uživatel přihlášen
        return redirect(url_for("login"))  # Pokud není, přesměrování na přihlášení
    return render_template("elipse.html")


@app.route("/draw")
def draw():
    if not session.get("prihlasen"):  # Kontrola, zda je uživatel přihlášen
        return redirect(url_for("login"))  # Pokud není, přesměrování na přihlášení
    return render_template("draw.html")


@app.route("/odhlaseni")
def odhlaseni():
    session.pop("prihlasen", None)  # Odstranění přihlášení ze session
    return redirect(url_for("login"))


@app.route('/get_dataset', methods=['GET'])
def get_dataset():
    files = [
        f for f in os.listdir(app.config['UPLOAD_FOLDER']) 
        if os.path.isfile(os.path.join(app.config['UPLOAD_FOLDER'], f))
    ]
    files.sort()
    return jsonify({'images': files}), 200


@app.route('/dataset/<filename>')
def get_dataset_image(filename):
    return send_from_directory(app.config['UPLOAD_FOLDER'], filename)


def get_user_folder_path(user_id):
    user_folder_path = os.path.join(app.config['RESULT_FOLDER'], safe_uid(user_id))
    os.makedirs(user_folder_path, exist_ok=True)
    return user_folder_path


def get_labeled_image_filename(original_filename):
    # create a filename like 'image-labeled.jpg'
    name, ext = os.path.splitext(original_filename)
    return f"{name}-labeled{ext}"


def get_labeled_text_filename(original_filename):
    # create a filename like 'image-labeled.txt'
    name, _ = os.path.splitext(original_filename)
    return f"{name}-labeled.txt"


def get_drawn_image_filename(original_filename):
    # create a filename like 'image-labeled.jpg'
    name, ext = os.path.splitext(original_filename)
    return f"{name}-drawn{ext}"


@app.route('/save_ellipse_image', methods=['POST'])
def save_ellipse_image():
    data = request.json
    image_data = data.get('image_data')
    filename = data.get('filename')
    user_id = data.get('uid')
    ellipse_properties = data.get('ellipse')
    ellipse_color = data.get('color')
    overwrite = data.get('overwrite', False)

    if not image_data or not filename or not user_id or not ellipse_properties:
        return jsonify({'error': 'Missing fields'}), 400

    if not ellipse_color:
        ellipse_color = "#ff0000"
    try:
        decoded_filename = safe_dataset_filename(filename)
        image_data = image_data.split(",")[1]
        img_data = base64.b64decode(image_data)

        user_folder_path = get_user_folder_path(user_id)

        labeled_img_name = get_labeled_image_filename(decoded_filename)
        labeled_img_path = os.path.join(user_folder_path, labeled_img_name)

        labeled_txt_name = get_labeled_text_filename(decoded_filename)
        labeled_txt_path = os.path.join(user_folder_path, labeled_txt_name)

        # If file exists and we're NOT overwriting -> 409
        if not overwrite and (
            os.path.exists(labeled_img_path) or os.path.exists(labeled_txt_path)
        ):
            return jsonify({'message': 'File already exists. Overwrite?'}), 409

        # Write the image
        with open(labeled_img_path, 'wb') as f:
            f.write(img_data)

        # Write ellipse props
        with open(labeled_txt_path, 'w') as f:
            f.write(f"x: {ellipse_properties['x']}\n")
            f.write(f"y: {ellipse_properties['y']}\n")
            f.write(f"rx: {ellipse_properties['rx']}\n")
            f.write(f"ry: {ellipse_properties['ry']}\n")
            f.write(f"color {ellipse_color}\n")
            f.write(f"rotation: {ellipse_properties['rotation']}\n")

        return jsonify({
            'result_path': f'/results/{user_id}/{labeled_img_name}'
        }), 200

    except HTTPException:
        raise
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/save_draw_image', methods=['POST'])
def save_draw_image():
    data = request.json
    image_data = data.get('image_data')
    filename = data.get('filename')
    user_id = data.get('uid')
    overwrite = data.get('overwrite', False)

    if not image_data or not filename or not user_id:
        return jsonify({'error': 'Missing fields'}), 400    

    try:
        decoded_filename = safe_dataset_filename(filename)
        image_data = image_data.split(",")[1]
        img_data = base64.b64decode(image_data)
        user_folder_path = get_user_folder_path(user_id)

        drawn_img_name = get_drawn_image_filename(decoded_filename)
        drawn_img_path = os.path.join(user_folder_path, drawn_img_name)

        if not overwrite and os.path.exists(drawn_img_path):
            return jsonify({'message': 'File already exists. Overwrite?'}), 409

        with open(drawn_img_path, 'wb') as f:
            f.write(img_data)
        return jsonify({
            'result_path': f'/results/{user_id}/{drawn_img_name}'
        }), 200
    except HTTPException:
        raise
    except Exception as e:
        return jsonify({"error": str(e)}), 500
    

@app.route('/get_results/<user_id>')
def get_results(user_id):
    valid_extensions = {'.png', '.jpg', '.jpeg', '.gif', '.bmp'}
    result_files = []

    user_folder_path = os.path.join(app.config['RESULT_FOLDER'], safe_uid(user_id))
    if os.path.isdir(user_folder_path):
        files = [
            file for file in os.listdir(user_folder_path)
            if os.path.splitext(file)[1].lower() in valid_extensions
        ]
        for file in files:
            result_files.append({
                'imageUrl': f'/results/{user_id}/{file}',
                'modified_time': os.path.getmtime(os.path.join(user_folder_path, file))
            })

    # sort by latest mod time
    result_files.sort(key=lambda x: x['modified_time'], reverse=True)

    return jsonify({'results': result_files}), 200


@app.route('/results/<user_id>/<filename>')
def get_result(user_id, filename):
    user_folder_path = os.path.join(app.config['RESULT_FOLDER'], safe_uid(user_id))
    return send_from_directory(user_folder_path, filename)


if __name__ == '__main__':
    # Development only: local machine, no debugger. In production run it with gunicorn (see README).
    app.run(host="127.0.0.1", port=5000, debug=False)
