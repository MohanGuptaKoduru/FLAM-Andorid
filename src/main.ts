import "./style.css";
import { SelectionManager } from "./ui-utils.js";
import { EvaluationManager } from "./evaluation-manager.js";

export interface Point {
  x: number;
  y: number;
}

export interface DetectedShape {
  type: "circle" | "triangle" | "rectangle" | "pentagon" | "star";
  confidence: number;
  boundingBox: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  center: Point;
  area: number;
}

export interface DetectionResult {
  shapes: DetectedShape[];
  processingTime: number;
  imageWidth: number;
  imageHeight: number;
}


export class ShapeDetector {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d")!;
  }

  async detectShapes(imageData: ImageData): Promise<DetectionResult> {
    const startTime = performance.now();
    const shapes: DetectedShape[] = [];

    try {
      const binaryImage = this.toBinary(imageData);
      const components = this.findConnectedComponents(
        binaryImage,
        imageData.width,
        imageData.height
      );

      for (const component of components) {
        
        if (component.pixels.length < 50) continue;

        const shape = this.classifyShape(
          component,
          imageData.width,
          imageData.height
        );
        if (shape) {
          shapes.push(shape);
        }
      }
    } catch (error) {
      console.error("Detection error:", error);
    }

    const processingTime = performance.now() - startTime;

    return {
      shapes,
      processingTime,
      imageWidth: imageData.width,
      imageHeight: imageData.height,
    };
  }

  private toBinary(imageData: ImageData): Uint8Array {
    const binary = new Uint8Array(imageData.width * imageData.height);
    const threshold = 128;

    for (let i = 0; i < imageData.data.length; i += 4) {
      const r = imageData.data[i];
      const g = imageData.data[i + 1];
      const b = imageData.data[i + 2];
      
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      binary[i / 4] = gray < threshold ? 1 : 0;
    }

    return binary;
  }

  private findConnectedComponents(
    binary: Uint8Array,
    width: number,
    height: number
  ) {
    const visited = new Uint8Array(width * height);
    const components: Array<{
      pixels: Point[];
      minX: number;
      minY: number;
      maxX: number;
      maxY: number;
    }> = [];

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const idx = y * width + x;
        if (binary[idx] === 1 && !visited[idx]) {
          const component = this.floodFill(
            binary,
            visited,
            x,
            y,
            width,
            height
          );
          if (component.pixels.length > 0) {
            components.push(component);
          }
        }
      }
    }

    return components;
  }

  private floodFill(
    binary: Uint8Array,
    visited: Uint8Array,
    startX: number,
    startY: number,
    width: number,
    height: number
  ) {
    const pixels: Point[] = [];
    const stack: Point[] = [{ x: startX, y: startY }];
    let minX = startX,
      minY = startY,
      maxX = startX,
      maxY = startY;

    while (stack.length > 0) {
      const { x, y } = stack.pop()!;
      const idx = y * width + x;

      if (
        x < 0 ||
        x >= width ||
        y < 0 ||
        y >= height ||
        visited[idx] ||
        binary[idx] === 0
      ) {
        continue;
      }

      visited[idx] = 1;
      pixels.push({ x, y });

      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);

      stack.push(
        { x: x + 1, y },
        { x: x - 1, y },
        { x, y: y + 1 },
        { x, y: y - 1 }
      );
    }

    return { pixels, minX, minY, maxX, maxY };
  }

  private classifyShape(
    component: any,
    width: number,
    height: number
  ): DetectedShape | null {
    const { pixels, minX, minY, maxX, maxY } = component;

    const boundingBox = {
      x: minX,
      y: minY,
      width: maxX - minX + 1,
      height: maxY - minY + 1,
    };

    const center = this.calculateCenter(pixels);
    const area = pixels.length;

    
    const contour = this.extractContour(pixels, width, height);
    if (contour.length < 3) return null;

    
    const hull = this.convexHull(contour);
    if (hull.length < 3) return null;

    
    const perimeter = this.calculateArcLength(hull);

    
    
    const epsilon = 0.045 * perimeter;

    
    const simplified = this.douglasPeucker(hull, epsilon);

    
    const originalPerimeter = this.calculateArcLength(contour);
    const circularity =
      originalPerimeter > 0
        ? (4 * Math.PI * area) / (originalPerimeter * originalPerimeter)
        : 0;

    
    const bbArea = boundingBox.width * boundingBox.height;
    const extent = bbArea > 0 ? area / bbArea : 0;

    
    const aspectRatio = boundingBox.width / boundingBox.height;

    
    const hullArea = this.polygonArea(hull);
    const solidity = hullArea > 0 ? area / hullArea : 1;
    const convexityDefects = this.countConvexityDefects(contour, hull);

    
    const vertexCount = simplified.length;

    console.log(
      `Shape analysis: vertices=${vertexCount}, circularity=${circularity.toFixed(
        3
      )}, extent=${extent.toFixed(3)}, solidity=${solidity.toFixed(
        3
      )}, defects=${convexityDefects}, aspectRatio=${aspectRatio.toFixed(2)}`
    );

    let type: DetectedShape["type"];
    let confidence: number;

    
    if (convexityDefects >= 4 && solidity < 0.85) {
      type = "star";
      confidence = 0.9;
    }
    
    else if (vertexCount === 3 && extent > 0.5) {
      
      type = "triangle";
      confidence = 0.93;
    }
    
    else if (vertexCount === 4 && extent > 0.8) {
      
      type = "rectangle";
      confidence = 0.95;
    }
    
    else if (vertexCount === 5) {
      type = "pentagon";
      confidence = 0.9;
    }
    
    else if (circularity > 0.8) {
      type = "circle";
      confidence = Math.min(0.95, 0.8 + circularity * 0.15);
    }
    
    else if (vertexCount >= 6 && vertexCount <= 12 && solidity < 0.85) {
      type = "star";
      confidence = 0.8;
    }
    
    else if (vertexCount >= 6 && vertexCount <= 7 && solidity > 0.85) {
      type = "pentagon";
      confidence = 0.75;
    }
    
    else if (vertexCount >= 8 && circularity > 0.65) {
      type = "circle";
      confidence = 0.85;
    } else {
      return null; 
    }

    return {
      type,
      confidence,
      boundingBox,
      center,
      area,
    };
  }

  
  private convexHull(points: Point[]): Point[] {
    if (points.length < 3) return points;

    
    let bottom = points[0];
    let bottomIndex = 0;
    for (let i = 1; i < points.length; i++) {
      if (
        points[i].y > bottom.y ||
        (points[i].y === bottom.y && points[i].x < bottom.x)
      ) {
        bottom = points[i];
        bottomIndex = i;
      }
    }

    
    const sorted = points.slice();
    const pivot = sorted.splice(bottomIndex, 1)[0];

    sorted.sort((a, b) => {
      const angleA = Math.atan2(a.y - pivot.y, a.x - pivot.x);
      const angleB = Math.atan2(b.y - pivot.y, b.x - pivot.x);
      if (angleA !== angleB) return angleA - angleB;
      
      const distA = Math.hypot(a.x - pivot.x, a.y - pivot.y);
      const distB = Math.hypot(b.x - pivot.x, b.y - pivot.y);
      return distA - distB;
    });

    const hull: Point[] = [pivot, sorted[0]];

    for (let i = 1; i < sorted.length; i++) {
      while (
        hull.length >= 2 &&
        this.crossProduct(
          hull[hull.length - 2],
          hull[hull.length - 1],
          sorted[i]
        ) <= 0
      ) {
        hull.pop();
      }
      hull.push(sorted[i]);
    }

    return hull;
  }

  private crossProduct(o: Point, a: Point, b: Point): number {
    return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  }

  
  private countConvexityDefects(contour: Point[], hull: Point[]): number {
    if (hull.length < 3 || contour.length < 3) return 0;

    const hullSet = new Set(hull.map((p) => `${p.x},${p.y}`));
    let defects = 0;

    
    for (let i = 0; i < hull.length; i++) {
      const start = hull[i];
      const end = hull[(i + 1) % hull.length];

      let maxDist = 0;

      
      for (const point of contour) {
        if (hullSet.has(`${point.x},${point.y}`)) continue;

        const dist = this.perpendicularDistance(point, start, end);

        
        const dx = end.x - start.x;
        const dy = end.y - start.y;
        const dot = (point.x - start.x) * dx + (point.y - start.y) * dy;
        const lenSq = dx * dx + dy * dy;

        if (dot >= 0 && dot <= lenSq) {
          if (dist > maxDist) {
            maxDist = dist;
          }
        }
      }

      
      const bbWidth = Math.abs(start.x - end.x) + Math.abs(start.y - end.y);
      if (maxDist > 5 && maxDist > bbWidth * 0.1) {
        defects++;
      }
    }

    return defects;
  }

  
  private polygonArea(points: Point[]): number {
    let area = 0;
    for (let i = 0; i < points.length; i++) {
      const j = (i + 1) % points.length;
      area += points[i].x * points[j].y;
      area -= points[j].x * points[i].y;
    }
    return Math.abs(area) / 2;
  }

  
  private calculateArcLength(contour: Point[]): number {
    let length = 0;
    for (let i = 0; i < contour.length; i++) {
      const p1 = contour[i];
      const p2 = contour[(i + 1) % contour.length];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      length += Math.sqrt(dx * dx + dy * dy);
    }
    return length;
  }

  
  private douglasPeucker(points: Point[], epsilon: number): Point[] {
    if (points.length <= 2) return points;

    let dmax = 0;
    let index = 0;
    const end = points.length - 1;

    for (let i = 1; i < end; i++) {
      const d = this.perpendicularDistance(points[i], points[0], points[end]);
      if (d > dmax) {
        index = i;
        dmax = d;
      }
    }

    if (dmax > epsilon) {
      const left = this.douglasPeucker(points.slice(0, index + 1), epsilon);
      const right = this.douglasPeucker(points.slice(index), epsilon);
      return [...left.slice(0, -1), ...right];
    } else {
      return [points[0], points[end]];
    }
  }

  private perpendicularDistance(
    point: Point,
    lineStart: Point,
    lineEnd: Point
  ): number {
    const dx = lineEnd.x - lineStart.x;
    const dy = lineEnd.y - lineStart.y;

    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) {
      return Math.hypot(point.x - lineStart.x, point.y - lineStart.y);
    }

    const num = Math.abs(
      dy * point.x -
        dx * point.y +
        lineEnd.x * lineStart.y -
        lineEnd.y * lineStart.x
    );
    const den = Math.sqrt(lenSq);

    return num / den;
  }

  private calculateCenter(pixels: Point[]): Point {
    let sumX = 0,
      sumY = 0;
    for (const p of pixels) {
      sumX += p.x;
      sumY += p.y;
    }
    return {
      x: Math.round(sumX / pixels.length),
      y: Math.round(sumY / pixels.length),
    };
  }

  private extractContour(
    pixels: Point[],
    width: number,
    height: number
  ): Point[] {
    const pixelSet = new Set(pixels.map((p) => p.y * width + p.x));
    const contourSet = new Set<string>();
    const contour: Point[] = [];

    for (const p of pixels) {
      const neighbors = [
        { x: p.x + 1, y: p.y },
        { x: p.x - 1, y: p.y },
        { x: p.x, y: p.y + 1 },
        { x: p.x, y: p.y - 1 },
      ];

      let isBoundary = false;
      for (const n of neighbors) {
        if (
          n.x < 0 ||
          n.x >= width ||
          n.y < 0 ||
          n.y >= height ||
          !pixelSet.has(n.y * width + n.x)
        ) {
          isBoundary = true;
          break;
        }
      }

      if (isBoundary) {
        const key = `${p.x},${p.y}`;
        if (!contourSet.has(key)) {
          contourSet.add(key);
          contour.push(p);
        }
      }
    }

    return this.sortContourPoints(contour);
  }

  private sortContourPoints(contour: Point[]): Point[] {
    if (contour.length === 0) return contour;

    const centerX = contour.reduce((sum, p) => sum + p.x, 0) / contour.length;
    const centerY = contour.reduce((sum, p) => sum + p.y, 0) / contour.length;

    return contour.sort((a, b) => {
      const angleA = Math.atan2(a.y - centerY, a.x - centerX);
      const angleB = Math.atan2(b.y - centerY, b.x - centerX);
      return angleA - angleB;
    });
  }

  loadImage(file: File): Promise<ImageData> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        this.canvas.width = img.width;
        this.canvas.height = img.height;
        this.ctx.drawImage(img, 0, 0);
        const imageData = this.ctx.getImageData(0, 0, img.width, img.height);
        resolve(imageData);
      };
      img.onerror = reject;
      img.src = URL.createObjectURL(file);
    });
  }
}

class ShapeDetectionApp {
  private detector: ShapeDetector;
  private imageInput: HTMLInputElement;
  private resultsDiv: HTMLDivElement;
  private testImagesDiv: HTMLDivElement;
  private evaluateButton: HTMLButtonElement;
  private evaluationResultsDiv: HTMLDivElement;
  private selectionManager: SelectionManager;
  private evaluationManager: EvaluationManager;

  constructor() {
    const canvas = document.getElementById(
      "originalCanvas"
    ) as HTMLCanvasElement;
    this.detector = new ShapeDetector(canvas);

    this.imageInput = document.getElementById("imageInput") as HTMLInputElement;
    this.resultsDiv = document.getElementById("results") as HTMLDivElement;
    this.testImagesDiv = document.getElementById(
      "testImages"
    ) as HTMLDivElement;
    this.evaluateButton = document.getElementById(
      "evaluateButton"
    ) as HTMLButtonElement;
    this.evaluationResultsDiv = document.getElementById(
      "evaluationResults"
    ) as HTMLDivElement;

    this.selectionManager = new SelectionManager();
    this.evaluationManager = new EvaluationManager(
      this.detector,
      this.evaluateButton,
      this.evaluationResultsDiv
    );

    this.setupEventListeners();
    this.loadTestImages().catch(console.error);
  }

  private setupEventListeners(): void {
    this.imageInput.addEventListener("change", async (event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (file) {
        await this.processImage(file);
      }
    });

    this.evaluateButton.addEventListener("click", async () => {
      const selectedImages = this.selectionManager.getSelectedImages();
      await this.evaluationManager.runSelectedEvaluation(selectedImages);
    });
  }

  private async processImage(file: File): Promise<void> {
    try {
      this.resultsDiv.innerHTML = "<p>Processing...</p>";

      const imageData = await this.detector.loadImage(file);
      const results = await this.detector.detectShapes(imageData);

      this.displayResults(results);
    } catch (error) {
      this.resultsDiv.innerHTML = `<p>Error: ${error}</p>`;
    }
  }

  private displayResults(results: DetectionResult): void {
    const { shapes, processingTime } = results;

    let html = `
      <p><strong>Processing Time:</strong> ${processingTime.toFixed(2)}ms</p>
      <p><strong>Shapes Found:</strong> ${shapes.length}</p>
    `;

    if (shapes.length > 0) {
      html += "<h4>Detected Shapes:</h4><ul>";
      shapes.forEach((shape) => {
        html += `
          <li>
            <strong>${
              shape.type.charAt(0).toUpperCase() + shape.type.slice(1)
            }</strong><br>
            Confidence: ${(shape.confidence * 100).toFixed(1)}%<br>
            Center: (${shape.center.x.toFixed(1)}, ${shape.center.y.toFixed(
          1
        )})<br>
            Area: ${shape.area.toFixed(1)}px²
          </li>
        `;
      });
      html += "</ul>";
    }

    this.resultsDiv.innerHTML = html;
  }

  private async loadTestImages(): Promise<void> {
    try {
      const module = await import("./test-images-data.js");
      const testImages = module.testImages;
      const imageNames = module.getAllTestImageNames();

      let html =
        '<h4>Click to upload your own image or use test images for detection. Right-click test images to select/deselect for evaluation:</h4><div class="evaluation-controls"><button id="selectAllBtn">Select All</button><button id="deselectAllBtn">Deselect All</button><span class="selection-info">0 images selected</span></div><div class="test-images-grid">';

      html += `
        <div class="test-image-item upload-item" onclick="triggerFileUpload()">
          <div class="upload-icon">📁</div>
          <div class="upload-text">Upload Image</div>
          <div class="upload-subtext">Click to select file</div>
        </div>
      `;

      imageNames.forEach((imageName) => {
        const dataUrl = testImages[imageName as keyof typeof testImages];
        const displayName = imageName
          .replace(/[_-]/g, " ")
          .replace(/\.(svg|png)$/i, "");
        html += `
          <div class="test-image-item" data-image="${imageName}" 
                onclick="loadTestImage('${imageName}', '${dataUrl}')" 
                oncontextmenu="toggleImageSelection(event, '${imageName}')">
            <img src="${dataUrl}" alt="${imageName}">
            <div>${displayName}</div>
          </div>
        `;
      });

      html += "</div>";
      this.testImagesDiv.innerHTML = html;

      this.selectionManager.setupSelectionControls();

      (window as any).loadTestImage = async (name: string, dataUrl: string) => {
        try {
          const response = await fetch(dataUrl);
          const blob = await response.blob();
          const file = new File([blob], name, { type: "image/svg+xml" });

          const imageData = await this.detector.loadImage(file);
          const results = await this.detector.detectShapes(imageData);
          this.displayResults(results);

          console.log(`Loaded test image: ${name}`);
        } catch (error) {
          console.error("Error loading test image:", error);
        }
      };

      (window as any).toggleImageSelection = (
        event: MouseEvent,
        imageName: string
      ) => {
        event.preventDefault();
        this.selectionManager.toggleImageSelection(imageName);
      };

      (window as any).triggerFileUpload = () => {
        this.imageInput.click();
      };
    } catch (error) {
      this.testImagesDiv.innerHTML = `
        <p>Test images not available. Run 'node convert-svg-to-png.js' to generate test image data.</p>
        <p>SVG files are available in the test-images/ directory.</p>
      `;
    }
  }
}

document.addEventListener("DOMContentLoaded", () => {
  new ShapeDetectionApp();
});