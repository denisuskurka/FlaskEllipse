# Image Ellipse Labeling Web App

A simple Flask-based web application for **annotating images with ellipses** and storing the results.  
You can:

- Upload or place images in the `uploads/` folder
- Enter your username (UID)
- Navigate through images
- Draw an ellipse and adjust its position, size, and rotation
- Save labeled images in `results/<username>/`
- See already labeled images and overwrite labels if needed

## Table of Contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Usage](#usage)
- [Folder Structure](#folder-structure)
- [How It Works](#how-it-works)
- [Customization](#customization)
- [License](#license)

---

## Features

1. **Ellipse Annotation**  
   - Drag to move the ellipse on the canvas.  
   - Adjust width (`rx`), height (`ry`), and rotation with sliders.  

2. **User-Aware**  
   - Each user (UID) sees a separate “Already Labeled” set of images.  

3. **Overwrite Detection**  
   - If you attempt to save an ellipse on an image that’s already labeled, the app asks for permission to overwrite.  

4. **Clean UI & Navigation**  
   - “Next” and “Back” buttons for both the unlabeled dataset and labeled images.  
   - Visual indicator if an image is already labeled.  

5. **Persistent Storage**  
   - Labeled images and their ellipse properties are stored in `results/<username>/`.  
   - Original images reside in `uploads/`.  

---

## Requirements

- **Python** 3.x
- **Flask** (e.g., `pip install flask`)
- **A modern browser** (Chrome, Firefox, Edge, etc.) to access the web interface

You may also need:
- **Pillow**, **OpenCV**, or other libraries only if you plan on post-processing images, but not strictly required for this basic labeling.

---

## Installation

1. **Clone or download** this repository.
2. **Create a virtual environment** (optional but recommended):  
   ```bash
   python -m venv venv
   source venv/bin/activate  # On Windows: venv\Scripts\activate
   ```
3. **Install dependencies**:  
   ```bash
   pip install flask
   ```
   (You can also check the `requirements.txt` if provided and install from there.)

4. **Create required folders**:
   - `uploads/` for your original images
   - `results/` automatically created by the app for saving labeled images

Place any images you want to label into the `uploads/` folder.

---

## Usage

1. **Run the Flask app** (development, local machine only):
   ```bash
   export FLASKELLIPSE_PASSWORD=... FLASKELLIPSE_SECRET_KEY=...
   python app.py
   ```
2. **Open** [http://127.0.0.1:5000](http://127.0.0.1:5000) in your browser.

3. **Enter your username (UID)** in the text box near the top-left.
4. Use the **Back** and **Next** buttons to navigate through the images in `uploads/`.
5. **Click the canvas** to set the ellipse or **drag** the ellipse around:
   - Mouse-down inside the ellipse to start dragging
   - Move the mouse
   - Mouse-up to release
6. **Adjust** the ellipse’s width (`rx`), height (`ry`), and rotation using the sliders below the canvas.
7. Click **Save Image** when satisfied.  
   - If the file already exists (e.g., you labeled it before), the app asks if you want to overwrite.
8. **Check** your labeled images in the **“Already Labeled”** section on the right.  
   - They are sorted by latest modification time.

---

## Deployment on a lab machine

The app holds patient images: run it only inside the university network, behind a firewall, with a
password, and never commit `uploads/` or `results/`.

```bash
git clone https://github.com/denisuskurka/FlaskEllipse.git ~/FlaskEllipse && cd ~/FlaskEllipse
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt   # needs python3-venv
mkdir -p uploads results ~/.config
cp deploy/flaskellipse.env.example ~/.config/flaskellipse.env && chmod 600 ~/.config/flaskellipse.env
# edit the password and secret key, then:
sudo cp deploy/flaskellipse.service /etc/systemd/system/ && sudo systemctl daemon-reload
sudo systemctl enable --now flaskellipse
sudo ufw allow from 10.0.0.0/8 to any port 5000 proto tcp   # repeat for the internal/VPN ranges only
```

Images go into `uploads/` (e.g. `rsync -av images/ osu3090@<host>:FlaskEllipse/uploads/`); labels are
written to `results/<username>/`. Logs: `journalctl -u flaskellipse -f`.

## Folder Structure

```
.
├── app.py               # Main Flask application
├── uploads/             # Place your unlabeled images here
├── results/             # Labeled images & ellipse text files
├── templates/
│   └── index.html       # Main page HTML
├── static/
│   ├── style.css        # CSS styles
│   └── scripts.js       # Frontend JavaScript
└── README.md            # (This file)
```

1. **app.py** – The main server logic.  
2. **templates/index.html** – The webpage layout.  
3. **static/style.css** – CSS styling for the UI.  
4. **static/scripts.js** – All client-side JavaScript.  

---

## How It Works

1. **Get Dataset**:  
   - The app reads filenames in `uploads/` and returns them as a list to the client.
2. **Select Image**:  
   - The user navigates with “Next” / “Back” to pick an image to label.
3. **Draw Ellipse**:  
   - The ellipse can be moved by dragging on the canvas.  
   - Sliders let you adjust its size and rotation in real-time.
4. **Save Ellipse**:  
   - On “Save Image,” the app encodes the canvas as a JPEG (Base64) and sends it to the Flask server.  
   - Flask writes the labeled image to `results/<username>/filename-labeled.jpg` and the ellipse properties to `results/<username>/filename-labeled.txt`.
5. **Already Labeled**:  
   - The client fetches labeled images from `results/<username>/` (sorted by modification time).  
   - The user can navigate them similarly, using “Next” / “Back.”
