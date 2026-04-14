export const downloadFile = async (fileUrl, fileName) => {
  try {
    // Fetch the file as a blob
    const response = await fetch(fileUrl);
    if (!response.ok) {
      throw new Error("Failed to fetch the file");
    }
    const blob = await response.blob();

    // Create a temporary URL for the blob
    const url = window.URL.createObjectURL(blob);

    // Create a temporary anchor element to trigger the download
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName || "downloaded-file"; // Set the default filename if none is provided
    document.body.appendChild(link);
    link.click();

    // Clean up
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
  } catch (error) {
    console.error("Error downloading file:", error);
    alert("Failed to download the file. Please try again.");
  }
};
