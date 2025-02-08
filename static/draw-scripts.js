document.addEventListener("DOMContentLoaded", () => {

    console.log("Document loaded, initializing script...");

    let currentUploadIndex = 0;
    let uploadList = [];
    let currentResultIndex = 0;
    let resultsList = [];  // stores drawn images for the user
    let drawing = false; // Flag for drawing
    let drawingColor = "red";

    const canvas = document.getElementById("image-canvas");
    const ctx = canvas.getContext("2d");
    ctx.globalCompositeOperation = "source-over"

    // --- Helper: Convert "filename.ext" -> "filename-drawn.ext"
    function getDrawnFilename(original) {
        const dotIdx = original.lastIndexOf(".");
        if (dotIdx < 0) {
            return original + "-drawn";
        }
        const name = original.substring(0, dotIdx);
        const ext = original.substring(dotIdx);
        return `${name}-drawn${ext}`;
    }

    // --- Helper: Check if this image is in resultsList
    function isAlreadyDrawn(originalFilename) {
        if (!originalFilename) return false;
        const drawnName = getDrawnFilename(originalFilename);
        return resultsList.some(
            (r) => r.imageUrl.split("/").pop() === drawnName
        );
    }

    // --- Fetch the list of all "uploads" images
    async function updateUploadNavigation() {
        console.log("Fetching upload list...");
        try {
            const response = await fetch(`/get_dataset`);
            if (response.ok) {
                const { images } = await response.json();
                uploadList = images;
                currentUploadIndex = 0;
                console.log("Upload list fetched:", uploadList);
                displayUpload();
            } else {
                console.error("Failed to fetch uploads: Response not OK");
            }
        } catch (error) {
            console.error("Error fetching uploads:", error);
        }
    }

    // --- Fetch the list of results for current user
    async function updateResultsNavigation(uid) {
        if (!uid) {
            console.warn("No UID provided. Skipping results fetching.");
            return;
        }
        console.log(`Fetching results for user: ${uid}`);
        try {
            const response = await fetch(`/get_results/${uid}`);
            if (response.ok) {
                const { results } = await response.json();
                resultsList = results.filter(results => results.imageUrl.includes("drawn"));
                currentResultIndex = 0;
                console.log("Results list fetched:", resultsList);
                displayResult();
            } else {
                console.error("Failed to fetch results: Response not OK");
            }
        } catch (error) {
            console.error("Error fetching results:", error);
        }
    }

    // --- Show the current upload on the canvas
    function displayUpload() {
        console.log(`Displaying upload at index: ${currentUploadIndex}`);
        const drawnIndicator = document.getElementById("drawn-indicator");
    
        const currentImageUpload = document.getElementById("current-image-upload");
        if (!currentImageUpload) {
            console.error("current-image-upload element not found.");
            return;
        }
    
        if (uploadList.length === 0) {
            console.warn("No uploads to display.");
            currentImageUpload.textContent = "No Image Selected";
            drawnIndicator.textContent = "";
            return;
        }
    
        const currentUpload = uploadList[currentUploadIndex];
        currentImageUpload.textContent = currentUpload;
    
        // Check if this image is already drawn
        if (isAlreadyDrawn(currentUpload)) {
            drawnIndicator.textContent = "Image is already drawn.";
        } else {
            drawnIndicator.textContent = "";
        }
    
        // Draw the image
        const img = new Image();
        const canvasWidth = 770;
        const canvasHeight = 580;
    
        img.onload = () => {
            console.log(`Loaded image: ${currentUpload}`);
            canvas.width = canvasWidth;
            canvas.height = canvasHeight;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        };
    
        img.onerror = () => {
            console.error(`Could not load image: ${currentUpload}`);
        };
    
        img.src = `/dataset/${currentUpload}`;
    }

    // --- Show the current drawn result
    function displayResult() {
        console.log(`Displaying result at index: ${currentResultIndex}`);
        if (resultsList.length === 0) {
            document.getElementById("selected-image").style.display = "none";
            document.getElementById("current-image-results").textContent = "No Image Selected";
            return;
        }

        const currentResult = resultsList[currentResultIndex];
        const resultImage = document.getElementById("selected-image");
        resultImage.src = currentResult.imageUrl + "?t=" + Date.now();

        resultImage.style.display = "block";
        const filenameOnly = currentResult.imageUrl.split('/').pop();
        document.getElementById("current-image-results").textContent = filenameOnly;
    }

    // --- Save button: calls /save_draw_image
    document.getElementById("save-button").addEventListener("click", async () => {
        console.log("Save button clicked.");
        const uid = document.getElementById("uid").value;
        if (!uid) {
            alert("Please enter a username (UID) before saving.");
            return;
        }

        const canvas = document.getElementById("image-canvas");
        const imageData = canvas.toDataURL("image/png",1);
        const filename = (uploadList.length > 0) ? uploadList[currentUploadIndex] : "default-image.png"; // nebo jakýkoliv název, který chcete použít
        if (!filename) {
            console.warn("No selected image to save.");
            return;
        }

        try {
            let response = await fetch("/save_draw_image", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    uid,
                    image_data: imageData,
                    filename,
                    overwrite: false
                })
            });
            if (response.status === 409) {
                const data = await response.json();
                console.log("Server says file exists:", data.message);
                const confirmOverwrite = confirm(data.message);
                if (confirmOverwrite){
                    // Try again with overwrite=true
                    response = await fetch("/save_draw_image", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            uid,
                            image_data: imageData,
                            filename,
                            overwrite: true
                        })
                    });
                    if (response.ok) {
                        console.log("Image overwritten successfully.");
                        // Refresh results for user
                        await updateResultsNavigation(uid);
                        displayUpload(); // re-check label indicator
                    } else {
                        console.error("Failed to overwrite image:", await response.text());
                    }
                } else {
                    console.log("User canceled overwrite.");
                }
            } else if (response.ok) {
                console.log("Image saved successfully (new file).");
                await updateResultsNavigation(uid);
                displayUpload(); // re-check label indicator
            } else {
                console.error("Failed to save image:", await response.text());
            }
        } catch (error) {
            console.error("Error saving image:", error);
        }
    });
    

    // --- Navigation in the "uploads" list
    document.getElementById("back-button-upload").addEventListener("click", () => {
        if (uploadList.length > 0) {
            currentUploadIndex = (currentUploadIndex - 1 + uploadList.length) % uploadList.length;
            displayUpload();
        }
    });

    document.getElementById("next-button-upload").addEventListener("click", () => {
        if (uploadList.length > 0) {
            currentUploadIndex = (currentUploadIndex + 1) % uploadList.length;
            displayUpload();
        }
    });

    // --- Navigation in the "results" list
    document.getElementById("back-button-results").addEventListener("click", () => {
        if (resultsList.length > 0) {
            currentResultIndex = (currentResultIndex - 1 + resultsList.length) % resultsList.length;
            displayResult();
        }
    });

    document.getElementById("next-button-results").addEventListener("click", () => {
        if (resultsList.length > 0) {
            currentResultIndex = (currentResultIndex + 1) % resultsList.length;
            displayResult();
        }
    });

    // --- Initialize on page load
    updateUploadNavigation();

    // If there's a pre-filled UID (e.g. from some saved state), fetch their results
    const uid = document.getElementById("uid").value;
    if (uid) {
        updateResultsNavigation(uid);
    }

    // On changing UID, re-fetch everything
    document.getElementById("uid").addEventListener("change", async (event) => {
        const newUid = event.target.value;
        console.log(`UID changed: ${newUid}`);
        await updateUploadNavigation();
        await updateResultsNavigation(newUid);
    });

    // --- Mouse event listeners for drawing
    canvas.addEventListener('mousedown', (e) => {
        drawing = true;
        ctx.beginPath();
        ctx.moveTo(e.offsetX, e.offsetY);
    });

    canvas.addEventListener('mousemove', (e) => {
        if (drawing) {
            ctx.lineTo(e.offsetX, e.offsetY);
            ctx.strokeStyle = drawingColor;
            ctx.fillStyle = drawingColor;
            ctx.lineCap = "round";
            ctx.globalAlpha = 1.0;
            ctx.stroke();
        }
    });

    canvas.addEventListener('mouseup', () => {
        drawing = false;
    });

    canvas.addEventListener('mouseleave', () => {
        drawing = false;
    });

    // Clear button functionality
    document.getElementById('clearButton').addEventListener('click', () => {
        displayUpload();
    });

    let colorButtons = document.querySelectorAll('.color-button');

    function selectButton(button) {
        colorButtons.forEach(b => b.classList.remove('selected'));
        button.classList.add('selected');  
      }

    document.querySelectorAll(".color-button").forEach(button => {
        button.addEventListener("click", (event) => {
            selectButton(button);
            const selectedColor = event.target.getAttribute("data-color");
            drawingColor = selectedColor; // Uložit vybranou barvu
            displayUpload(); // Aktualizovat zobrazení
        });
    });
    selectButton(colorButtons[0]); 
});
