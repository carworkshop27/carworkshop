"use client";

// CW_PDF_OPTIMIZER_V1

export const PDF_OPTIMIZATION_CONFIG = Object.freeze({
  preferredSize: 2 * 1024 * 1024,
  targetSize: 4 * 1024 * 1024,
});

export function formatFileSize(bytes) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function isPdfFile(file) {
  return Boolean(
    file &&
    (
      file.type === "application/pdf" ||
      file.name?.toLowerCase().endsWith(".pdf")
    )
  );
}

export async function optimizePdf(
  file,
  options = {}
) {
  if (!file) {
    throw new Error("No file selected.");
  }

  const preferredSize =
    options.preferredSize ??
    PDF_OPTIMIZATION_CONFIG.preferredSize;

  const targetSize =
    options.targetSize ??
    PDF_OPTIMIZATION_CONFIG.targetSize;

  const originalSize = file.size;

  const result = (
    outputFile,
    status,
    reason = null
  ) => ({
    file: outputFile,
    status,
    reason,
    originalSize,
    optimizedSize: outputFile.size,
    savedBytes: Math.max(
      originalSize - outputFile.size,
      0
    ),
    reductionPercent: originalSize
      ? Math.max(
          0,
          Math.round(
            (1 - outputFile.size / originalSize) * 100
          )
        )
      : 0,
    withinPreferredSize:
      outputFile.size <= preferredSize,
    withinTargetSize:
      outputFile.size <= targetSize,
  });

  if (!isPdfFile(file)) {
    return result(file, "skipped", "Not a PDF");
  }

  if (options.preserveOriginal === true) {
    return result(
      file,
      "preserved",
      "Original document required"
    );
  }

  if (originalSize <= preferredSize) {
    return result(
      file,
      "skipped",
      "Already within preferred size"
    );
  }

  try {
    const {
      PDFDocument,
      PDFName,
    } = await import("pdf-lib");

    const sourceBytes = await file.arrayBuffer();

    const document = await PDFDocument.load(
      sourceBytes,
      {
        ignoreEncryption: false,
        updateMetadata: false,
        throwOnInvalidObject: true,
      }
    );

    // Preserve documents containing signature fields,
    // interactive forms or permission restrictions.

    const hasForms = document.catalog.has(
      PDFName.of("AcroForm")
    );

    const hasPermissions = document.catalog.has(
      PDFName.of("Perms")
    );

    const hasSignatureObjects =
      document.context
        .enumerateIndirectObjects()
        .some(([, object]) => {
          if (typeof object?.get !== "function") {
            return false;
          }

          return (
            String(object.get(PDFName.of("Type"))) === "/Sig" ||
            String(object.get(PDFName.of("FT"))) === "/Sig" ||
            object.has?.(PDFName.of("ByteRange"))
          );
        });

    if (
      hasForms ||
      hasPermissions ||
      hasSignatureObjects
    ) {
      return result(
        file,
        "preserved",
        "Form or signature protection"
      );
    }

    const originalPageCount =
      document.getPageCount();

    const optimizedBytes = await document.save({
      useObjectStreams: true,
      addDefaultPage: false,
      updateFieldAppearances: false,
      objectsPerTick: 50,
    });

    if (
      optimizedBytes.byteLength >= originalSize
    ) {
      return result(
        file,
        "unchanged",
        "No size reduction available"
      );
    }

    // Verify that the optimized document can be reopened.

    const verifiedDocument =
      await PDFDocument.load(
        optimizedBytes,
        {
          updateMetadata: false,
          throwOnInvalidObject: true,
        }
      );

    if (
      verifiedDocument.getPageCount() !==
      originalPageCount
    ) {
      return result(
        file,
        "preserved",
        "Page count verification failed"
      );
    }

    const optimizedFile = new File(
      [optimizedBytes],
      file.name,
      {
        type: "application/pdf",
        lastModified: file.lastModified,
      }
    );

    return result(
      optimizedFile,
      "optimized"
    );

  } catch (error) {
    console.warn(
      "PDF optimization skipped:",
      error?.message || "Unknown error"
    );

    return result(
      file,
      "preserved",
      "PDF could not be safely optimized"
    );
  }
}

// CW_PDF_UPLOAD_PREPARATION_V1

export async function prepareInvoiceUpload(file) {
  if (!file || file.size === 0) {
    throw new Error("Please select a valid invoice document.");
  }

  const result = await optimizePdf(file);

  if (!result.withinTargetSize) {
    throw new Error(
      `Invoice size is ${formatFileSize(result.optimizedSize)}. ` +
      `Maximum upload size is 4 MB. ` +
      `The document could not be reduced sufficiently without risking quality. ` +
      `Please select a smaller document.`
    );
  }

  return result.file;
}
