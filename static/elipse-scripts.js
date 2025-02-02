document.addEventListener("DOMContentLoaded", () => {

    console.log("Document loaded, initializing script...");
    const ellipseReset = {
        x: 150, // Default ellipse location
        y: 150,
        rx: 20,
        ry: 15,
        rotation: 150,
    };

    let currentUploadIndex = 0;
    let uploadList = [];
    let currentResultIndex = 0;
    let resultsList = [];  // stores labeled images for the user
    let ellipseProperties = { ...ellipseReset };
    let isDragging = false;
    let dragOffset = { x: 0, y: 0 };

    // --- Helper: Convert "filename.ext" -> "filename-labeled.ext"
    function getLabeledFilename(original) {
        const dotIdx = original.lastIndexOf(".");
        if (dotIdx < 0) {
            // no extension
            return original + "-labeled";
        }
        const name = original.substring(0, dotIdx);
        const ext = original.substring(dotIdx); // includes '.'
        return `${name}-labeled${ext}`;
    }

    // --- Helper: Check if this image is in resultsList
    function isAlreadyLabeled(originalFilename) {
        if (!originalFilename) return false;
        const labeledName = getLabeledFilename(originalFilename); // e.g. "01-labeled.ext"
        
        // Check if resultsList has an imageUrl containing that labeledName
        return resultsList.some(
            (r) => r.imageUrl.split("/").pop() === labeledName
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
                currentUploadIndex = 0; // Start with the first image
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
                resultsList = results.filter(results => results.imageUrl.includes("labeled"));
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
        const labeledIndicator = document.getElementById("labeled-indicator");

        if (uploadList.length === 0) {
            console.warn("No uploads to display.");
            document.getElementById("current-image-upload").textContent = "No Image Selected";
            labeledIndicator.textContent = "";
            return;
        }

        const currentUpload = uploadList[currentUploadIndex];
        document.getElementById("current-image-upload").textContent = currentUpload;

        // Check if this image is already labeled
        if (isAlreadyLabeled(currentUpload)) {
            labeledIndicator.textContent = "Image is already labeled.";
        } else {
            labeledIndicator.textContent = "";
        }

        // Draw
        const canvas = document.getElementById("image-canvas");
        const ctx = canvas.getContext("2d");
        const img = new Image();
        const canvasWidth = 770;
        const canvasHeight = 580;
        

        img.onload = () => {
            console.log(`Loaded image: ${currentUpload}`);
            canvas.width = canvasWidth;
            canvas.height = canvasHeight;

            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.globalCompositeOperation = "source-over";
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            drawEllipse(ctx);
        };

        img.onerror = () => {
            console.error(`Could not load image: ${currentUpload}`);
        };

        img.src = `/dataset/${currentUpload}`;
    }

    // --- Show the current labeled result
    function displayResult() {
        console.log(`Displaying result at index: ${currentResultIndex}`);
        if (resultsList.length === 0) {
            document.getElementById("selected-image").style.display = "none";
            document.getElementById("current-image-results").textContent = "No Image Selected";
            return;
        }

        const currentResult = resultsList[currentResultIndex];
        const resultImage = document.getElementById("selected-image");
        // cache-bust to ensure updated image if overwritten
        resultImage.src = currentResult.imageUrl + "?t=" + Date.now();

        resultImage.style.display = "block";
        const filenameOnly = currentResult.imageUrl.split('/').pop();
        document.getElementById("current-image-results").textContent = filenameOnly;
    }

    // --- Draw the ellipse
    function drawEllipse(ctx) {
        ctx.beginPath();
        ctx.ellipse(
            ellipseProperties.x,
            ellipseProperties.y,
            ellipseProperties.rx,
            ellipseProperties.ry,
            (ellipseProperties.rotation * Math.PI) / 180,
            0,
            2 * Math.PI
        );
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = ellipseProperties.color || "red";
        ctx.fillStyle = ellipseProperties.color || "red";
        ctx.lineCap = "round";
        ctx.globalAlpha = 1.0;
        ctx.lineWidth = 3;
        ctx.stroke();
    }

    // --- Update slider text
    function updateSliderValues() {
        document.getElementById("size-value").textContent = ellipseProperties.rx/4;
        document.getElementById("rotation-value").textContent = ellipseProperties.rotation;
    }

    // --- Save button: calls /save_ellipse_image
    document.getElementById("save-button").addEventListener("click", async () => {
        console.log("Save button clicked.");
        const uid = document.getElementById("uid").value;
        if (!uid) {
            alert("Please enter a username (UID) before saving.");
            return;
        }

        const canvas = document.getElementById("image-canvas");
        const imageData = canvas.toDataURL("image/png",1);
        const filename = (uploadList.length > 0) ? uploadList[currentUploadIndex] : null;
        if (!filename) {
            console.warn("No selected image to save.");
            return;
        }

        try {
            // Attempt with overwrite = false
            let response = await fetch("/save_ellipse_image", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    uid,
                    image_data: imageData,
                    filename,
                    ellipse: ellipseProperties,
                    color: ellipseProperties.color,
                    overwrite: false
                })
            });

            // If file exists, server returns 409
            if (response.status === 409) {
                const data = await response.json();
                console.log("Server says file exists:", data.message);
                const confirmOverwrite = confirm(data.message);
                if (confirmOverwrite) {
                    // Try again with overwrite=true
                    response = await fetch("/save_ellipse_image", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            uid,
                            image_data: imageData,
                            filename,
                            ellipse: ellipseProperties,
                            color: ellipseProperties.color,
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

    // --- Slider logic
    document.getElementById("size-slider").addEventListener("input", (e) => {
        ellipseProperties.rx = parseInt(e.target.value, 10)*4;
        ellipseProperties.ry = parseInt(e.target.value, 10)*3;
        updateSliderValues();
        displayUpload();
    });


    document.getElementById("rotation-slider").addEventListener("input", (e) => {
        ellipseProperties.rotation = parseInt(e.target.value, 10);
        updateSliderValues();
        displayUpload();
    });

    // --- Initialize on page load
    updateUploadNavigation();
    updateSliderValues();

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

    // --- Ellipse dragging
    const canvas = document.getElementById("image-canvas");
    canvas.addEventListener("mousedown", (event) => {
        const rect = canvas.getBoundingClientRect();
        const mouseX = event.clientX - rect.left;
        const mouseY = event.clientY - rect.top;

        const dx = mouseX - ellipseProperties.x;
        const dy = mouseY - ellipseProperties.y;
        // Check if inside ellipse
        const dist = Math.sqrt(
            Math.pow(dx / ellipseProperties.rx, 2) + 
            Math.pow(dy / ellipseProperties.ry, 2)
        );
        if (dist <= 1) {
            isDragging = true;
            dragOffset.x = dx;
            dragOffset.y = dy;
        }
    });

    canvas.addEventListener("mousemove", (event) => {
        if (isDragging) {
            const rect = canvas.getBoundingClientRect();
            ellipseProperties.x = event.clientX - rect.left - dragOffset.x;
            ellipseProperties.y = event.clientY - rect.top - dragOffset.y;
            displayUpload();
        }
    });

    canvas.addEventListener("mouseup", () => {
        isDragging = false;
    });

    canvas.addEventListener("mouseleave", () => {
        isDragging = false;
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
            ellipseProperties.color = selectedColor; 
            displayUpload(); 
        });
    });
    
    selectButton(colorButtons[0]);  
      
});
