console.log("Content script injected successfully");

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.type === "GET_VIDEO") {
    const title = document.title;
    const url = window.location.href;

    const thumbnailMeta = document.querySelector('meta[property="og:image"]');
    const thumbnail = thumbnailMeta ? thumbnailMeta.content : "";

    sendResponse({
      title,
      url,
      thumbnail
    });
  }
});
