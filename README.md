# Shape Detector

This project is a web-based application that detects shapes in images. It is built with TypeScript and Vite.

## Features

*   **Shape Detection**: The application can detect shapes such as circles, squares, triangles, and stars in images.
*   **Image Input**: You can upload your own images or use the provided test images.
*   **Evaluation**: The application includes an evaluation system to test the accuracy of the shape detection algorithm.
*   **UI**: The application has a user-friendly interface for interacting with the shape detection and evaluation features.

## main.ts Overview

The `src/main.ts` file is the core of the application and contains the following key components:

*   **`ShapeDetector` class**: This class contains the main logic for shape detection, including:
    *   `detectShapes()`: The main function that orchestrates the shape detection process.
    *   `toBinary()`: Converts the input image to a binary image.
    *   `findConnectedComponents()`: Finds connected components in the binary image.
    *   `classifyShape()`: Classifies the shape of each connected component.
*   **`ShapeDetectionApp` class**: This class manages the user interface and interactions, including:
    *   Initializing the `ShapeDetector`.
    *   Handling image input and selection.
    *   Running the shape detection and evaluation.
    *   Displaying the results.

## Getting Started

1.  Install the dependencies:
    ```bash
    npm install
    ```
2.  Start the development server:
    ```bash
    npm run dev
    ```
3.  Open your browser to `http://localhost:5173/`.


