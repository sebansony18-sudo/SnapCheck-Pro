
const imageInput = document.getElementById("imageInput");
const preview = document.getElementById("preview");
const analyzeBtn = document.getElementById("analyzeBtn");
const results = document.getElementById("results");
const statusText = document.getElementById("status");

let uploadedImage = null;
let currentFileName = "";

// Load image
imageInput.addEventListener("change", function () {
    const file = this.files[0];

    if (!file) return;

    if (!["image/jpeg", "image/png"].includes(file.type)) {
        statusText.textContent = "Please upload JPG or PNG only.";
        return;
    }

    if (file.size > 10 * 1024 * 1024) {
        statusText.textContent = "Image must be smaller than 10 MB.";
        return;
    }

    const reader = new FileReader();

    reader.onload = function (event) {
        const img = new Image();

        img.onload = function () {
            uploadedImage = img;
	    readCameraMetadata(file);
            currentFileName = file.name;

            preview.src = event.target.result;
            preview.hidden = false;

            document.getElementById("fileName").textContent =
                file.name;

            analyzeBtn.disabled = false;
            results.hidden = true;
            statusText.textContent = "Image uploaded successfully!";
        };

        img.onerror = function () {
            statusText.textContent = "Unable to load this image.";
        };

        img.src = event.target.result;
    };

    reader.readAsDataURL(file);
});

// Calculate image quality
analyzeBtn.addEventListener("click", function () {
    if (!uploadedImage) return;

    analyzeBtn.disabled = true;
    statusText.textContent = "Analyzing photograph...";

    // Create canvas
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", {
        willReadFrequently: true
    });

    // Resize for faster analysis
    const scale = Math.min(
        1,
        700 / Math.max(uploadedImage.width, uploadedImage.height)
    );

    canvas.width = Math.max(
        1, Math.round(uploadedImage.width * scale)
    );

    canvas.height = Math.max(
        1, Math.round(uploadedImage.height * scale)
    );

    context.drawImage(
        uploadedImage, 0, 0, canvas.width, canvas.height
    );

    const imageData = context.getImageData(
        0, 0, canvas.width, canvas.height
    );

    const pixels = imageData.data;
    const width = canvas.width;
    const height = canvas.height;

    let brightnessTotal = 0;

    const gray = new Float32Array(width * height);

    // Convert image into grayscale
    for (let i = 0, p = 0; i < pixels.length; i += 4, p++) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];

        const value = 0.299 * r + 0.587 * g + 0.114 * b;

        gray[p] = value;
        brightnessTotal += value;
    }

    // Average brightness
    const brightness = brightnessTotal / gray.length;

    // Calculate Laplacian variance for sharpness
    let laplacianTotal = 0;
    let laplacianSquareTotal = 0;
    let count = 0;

    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {

            const i = y * width + x;

            const laplacian =
                gray[i - width] +
                gray[i + width] +
                gray[i - 1] +
                gray[i + 1] -
                4 * gray[i];

            laplacianTotal += laplacian;
            laplacianSquareTotal += laplacian * laplacian;
            count++;
        }
    }

    const mean = laplacianTotal / count;

    const sharpnessVariance =
        (laplacianSquareTotal / count) - (mean * mean);

    const sharpness = Math.max(
        0,
        Math.min(100, sharpnessVariance / 5)
    );

    // Resolution
    const originalWidth = uploadedImage.width;
    const originalHeight = uploadedImage.height;

    const totalPixels = originalWidth * originalHeight;

    const megapixels = totalPixels / 1000000;

    const resolutionScore = Math.min(
        100,
        (megapixels / 2) * 100
    );

    // Brightness score
    const brightnessScore = Math.max(
        0,
        100 - Math.abs(brightness - 127.5) * 1.2
    );

    // Overall score
    const qualityScore = Math.round(
        sharpness * 0.45 +
        brightnessScore * 0.30 +
        resolutionScore * 0.25
    );

    // Blur detection
    let blurStatus;

    if (sharpnessVariance < 50) {
        blurStatus = "Very Blurry";
    } else if (sharpnessVariance < 100) {
        blurStatus = "Possibly Blurry";
    } else {
        blurStatus = "Sharp Image";
    }

    // Quality label
    let qualityLabel;

    if (qualityScore >= 80) {
        qualityLabel = "Excellent Quality";
    } else if (qualityScore >= 60) {
        qualityLabel = "Good Quality";
    } else if (qualityScore >= 40) {
        qualityLabel = "Average Quality";
    } else {
        qualityLabel = "Needs Improvement";
    }

    // Display results
    document.getElementById("score").textContent =
        qualityScore + "/100";

    document.getElementById("qualityLabel").textContent =
        qualityLabel;

    document.getElementById("sharpness").textContent =
        Math.round(sharpness) + "/100";

    document.getElementById("brightness").textContent =
        Math.round(brightness) + "/255";

    document.getElementById("blur").textContent =
        blurStatus;

    document.getElementById("resolution").textContent =
        originalWidth + " × " + originalHeight;

    // Generate suggestions
    const suggestions = [];

    if (sharpnessVariance < 100) {
        suggestions.push(
            "The image may be blurry. Use a steady camera and focus properly."
        );
    }

    if (brightness < 70) {
        suggestions.push(
            "The image is too dark. Increase exposure or use more light."
        );
    } else if (brightness > 190) {
        suggestions.push(
            "The image is too bright. Reduce exposure or adjust lighting."
        );
    } else {
        suggestions.push(
            "Brightness is within a balanced range."
        );
    }

    if (megapixels < 2) {
        suggestions.push(
            "Low resolution detected. Use a higher-resolution image."
        );
    }

    if (sharpnessVariance >= 100) {
        suggestions.push(
            "Image sharpness looks acceptable."
        );
    }

    if (qualityScore >= 80) {
        suggestions.push(
            "Good result! Your photograph has a strong overall quality score."
        );
    }

    const list = document.getElementById("suggestionsList");
    list.innerHTML = "";

    suggestions.forEach(function (suggestion) {
        const item = document.createElement("li");
        item.textContent = suggestion;
        list.appendChild(item);
    });

    results.hidden = false;

    // Save analysis history
    saveHistory(currentFileName, qualityScore, qualityLabel);

    statusText.textContent = "Analysis completed successfully!";
    analyzeBtn.disabled = false;
});

// Save previous results
function saveHistory(name, score, label) {
    let history = JSON.parse(
        localStorage.getItem("snapHistory") || "[]"
    );

    history.unshift({
        name: name,
        score: score,
        label: label,
        date: new Date().toLocaleString()
    });

    history = history.slice(0, 10);

    localStorage.setItem(
        "snapHistory",
        JSON.stringify(history)
    );

    displayHistory();
}

// Display history
function displayHistory() {
    const history = JSON.parse(
        localStorage.getItem("snapHistory") || "[]"
    );

    const historyList = document.getElementById("historyList");

    historyList.innerHTML = "";

    if (history.length === 0) {
        const item = document.createElement("li");
        item.textContent = "No previous analysis found.";
        historyList.appendChild(item);
        return;
    }

    history.forEach(function (record) {
        const item = document.createElement("li");

        item.textContent =
            record.name + " | " +
            record.score + "/100 | " +
            record.label + " | " +
            record.date;

        historyList.appendChild(item);
    });
}

// Clear history
document.getElementById("clearHistory").addEventListener(
    "click",
    function () {
        localStorage.removeItem("snapHistory");
        displayHistory();
    }
);

// Load saved history
displayHistory();

async function readCameraMetadata(file) {

    const fields = {
        cameraModel: "Not available",
        shutterSpeed: "Not available",
        iso: "Not available",
        aperture: "Not available",
        focalLength: "Not available",
        exposureComp: "Not available",
        flash: "Not available",
        lensModel: "Not available"
    };

    try {
        const data = await exifr.parse(file);

        if (!data) {
            document.getElementById("metadataStatus").textContent =
                "No camera metadata found in this image.";
        } else {

            if (data.Make || data.Model) {
                fields.cameraModel =
                    [data.Make, data.Model]
                    .filter(Boolean).join(" ");
            }

            if (data.ExposureTime) {
                const time = data.ExposureTime;

                fields.shutterSpeed = time < 1
                    ? "1/" + Math.round(1 / time) + " sec"
                    : time + " sec";
            }

            if (data.ISO !== undefined) {
                fields.iso = "ISO " + data.ISO;
            }

            if (data.FNumber !== undefined) {
                fields.aperture = "f/" +
                    Number(data.FNumber).toFixed(1);
            }

            if (data.FocalLength !== undefined) {
                fields.focalLength =
                    data.FocalLength + " mm";
            }

            if (data.ExposureCompensation !== undefined) {
                fields.exposureComp =
                    data.ExposureCompensation + " EV";
            }

            if (data.Flash !== undefined) {
                fields.flash = data.Flash;
            }

            if (data.LensModel) {
                fields.lensModel = data.LensModel;
            }

            document.getElementById("metadataStatus").textContent =
                "Camera metadata analysis completed.";
        }

    } catch (error) {
        document.getElementById("metadataStatus").textContent =
            "Unable to read EXIF metadata.";
    }

    Object.keys(fields).forEach(function (key) {
        document.getElementById(key).textContent = fields[key];
    });
}

// ======================================
// SNAPCHECK PRO - WHATSAPP EXIF ANALYZER
// ======================================

const imageInput = document.getElementById("imageInput");
const exifResults = document.getElementById("exifResults");

if (imageInput && exifResults) {

    imageInput.addEventListener("change", async function () {

        const file = this.files[0];

        if (!file) return;

        if (!file.type.startsWith("image/")) {
            exifResults.textContent = "Please upload a valid image.";
            return;
        }

        exifResults.textContent = "Analyzing image metadata...";

        try {
            // Read EXIF metadata
            const exif = await exifr.parse(file);

            if (!exif) {
                exifResults.textContent =
                    "No EXIF metadata found. WhatsApp may have removed it.";
                return;
            }

            // Read camera information
            const make = exif.Make || "Not available";
            const model = exif.Model || "Not available";

            // ISO can have different tag names
            const iso =
                exif.ISO ??
                exif.PhotographicSensitivity ??
                exif.ISOSpeedRatings ??
                "Not available";

            // Shutter speed
            let shutter = "Not available";

            if (exif.ExposureTime !== undefined) {
                const exposure = exif.ExposureTime;

                shutter = exposure < 1
                    ? `1/${Math.round(1 / exposure)} sec`
                    : `${exposure} sec`;

            } else if (exif.ShutterSpeedValue !== undefined) {
                const seconds = Math.pow(2, -exif.ShutterSpeedValue);

                shutter = seconds < 1
                    ? `1/${Math.round(1 / seconds)} sec`
                    : `${seconds.toFixed(2)} sec`;
            }

            // Aperture
            const aperture = exif.FNumber !== undefined
                ? `f/${exif.FNumber}`
                : "Not available";

            // Focal length
            const focalLength = exif.FocalLength !== undefined
                ? `${exif.FocalLength} mm`
                : "Not available";

            // Capture date
            const date =
                exif.DateTimeOriginal ||
                exif.CreateDate ||
                "Not available";

            // Additional information
            const lens = exif.LensModel || "Not available";

            const details = [
                ["Camera Brand", make],
                ["Camera Model", model],
                ["ISO", iso],
                ["Shutter Speed", shutter],
                ["Aperture", aperture],
                ["Focal Length", focalLength],
                ["Lens Model", lens],
                ["Date Captured", date]
            ];

            // Display the results safely
            exifResults.replaceChildren();

            const heading = document.createElement("h3");
            heading.textContent = "Image EXIF Details";
            exifResults.appendChild(heading);

            details.forEach(([label, value]) => {
                const row = document.createElement("p");
                const strong = document.createElement("strong");

                strong.textContent = label + ": ";

                row.appendChild(strong);
                row.appendChild(
                    document.createTextNode(String(value))
                );

                exifResults.appendChild(row);
            });

            const note = document.createElement("p");
            note.textContent =
                "EXIF information shown is the metadata available in this uploaded file.";

            exifResults.appendChild(note);

        } catch (error) {
            console.error("EXIF Analysis Error:", error);

            exifResults.textContent =
                "Unable to read EXIF metadata from this image.";
        }
    });
}


