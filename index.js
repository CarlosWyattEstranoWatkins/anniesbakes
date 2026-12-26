const menuButton = document.querySelector(".menu-toggle");
const nav = document.querySelector(".site-nav");

const renderOrderReview = (review, lines) => {
    if (!review) return;
    const list = review.querySelector("ul");
    if (!list) return;
    list.replaceChildren();
    lines.filter((line) => line.trim()).forEach((line) => {
        const item = document.createElement("li");
        item.textContent = line;
        list.appendChild(item);
    });
    review.hidden = false;
};

const generatedOrderMessages = {};
const OWNER_WHATSAPP_NUMBER = "27791939065";
const generatedOrderLinks = {};
const generatedOrderFiles = {};
const ORDER_STORAGE_KEY = "annies-bakes-orders";

const loadStoredOrders = () => {
    try {
        return JSON.parse(localStorage.getItem(ORDER_STORAGE_KEY) || "[]");
    } catch (error) {
        return [];
    }
};

const saveStoredOrders = (orders) => {
    localStorage.setItem(ORDER_STORAGE_KEY, JSON.stringify(orders));
};

const saveOrderToManagement = (orderReference, message, ownerLink) => {
    const orders = loadStoredOrders();
    orders.unshift({
        id: orderReference.id,
        submitted: orderReference.date,
        status: "new",
        message,
        ownerLink,
        referenceImage: ""
    });
    saveStoredOrders(orders.slice(0, 100));
};

const createOrderReference = () => {
    const now = new Date();
    const stamp = now.toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
    const random = Math.random().toString(36).slice(2, 6).toUpperCase();
    return {
        id: `AB-${stamp}-${random}`,
        date: now.toLocaleString("en-ZA", {
            dateStyle: "medium",
            timeStyle: "short"
        })
    };
};

const encodeOrderLinkData = (message) => {
    const bytes = new TextEncoder().encode(message);
    let binary = "";
    bytes.forEach((byte) => {
        binary += String.fromCharCode(byte);
    });
    return btoa(binary)
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/g, "");
};

const decodeOrderLinkData = (encoded) => {
    try {
        const base64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
        const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
        const binary = atob(padded);
        const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
        return new TextDecoder().decode(bytes);
    } catch (error) {
        return "";
    }
};

const buildOwnerOrderLink = (message) => {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = `order=${encodeOrderLinkData(message)}`;
    return url.toString();
};

const copyOrderLink = async (orderKey, button) => {
    const link = generatedOrderLinks[orderKey];
    if (!link) return;
    try {
        await navigator.clipboard.writeText(link);
        const label = button.querySelector("span");
        if (label) {
            label.textContent = "Order link copied";
            window.setTimeout(() => { label.textContent = "Copy order link"; }, 1800);
        }
    } catch (error) {
        window.prompt("Copy this customer order link:", link);
    }
};

const shareOrderPdf = async (orderKey, title) => {
    const baseMessage = generatedOrderMessages[orderKey];
    if (!baseMessage) return;
    const orderReference = createOrderReference();
    const ownerLink = buildOwnerOrderLink(`${baseMessage}\nOrder reference: ${orderReference.id}`);
    saveOrderToManagement(orderReference, baseMessage, ownerLink);
    const message = [
        `ANNIE'S BAKES - CAKE ORDER`,
        `Order reference: ${orderReference.id}`,
        `Submitted: ${orderReference.date}`,
        "",
        baseMessage,
        "",
        `View customer selections: ${ownerLink}`
    ].join("\n");

    if (!window.jspdf?.jsPDF) {
        window.alert("The PDF service could not load. Please check your internet connection and try again.");
        return;
    }

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: "pt", format: "a4" });
    const pageWidth = pdf.internal.pageSize.getWidth();
    const margin = 40;
    let y = 55;

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(18);
    pdf.text("Annie's Bakes - Cake Order", margin, y);
    y += 30;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);

    message.split("\n").forEach((line) => {
        const wrapped = pdf.splitTextToSize(line, pageWidth - margin * 2);
        wrapped.forEach((textLine) => {
            if (y > 800) {
                pdf.addPage();
                y = 55;
            }
            pdf.text(textLine, margin, y);
            y += 16;
        });
    });

    const referenceFile = generatedOrderFiles[orderKey];
    if (referenceFile && ["image/jpeg", "image/png"].includes(referenceFile.type)) {
        try {
            const dataUrl = await new Promise((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(reader.result);
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(referenceFile);
            });
            if (y > 700) {
                pdf.addPage();
                y = 55;
            }
            pdf.setFont("helvetica", "bold");
            pdf.text("Cake reference image", margin, y);
            y += 12;
            const format = referenceFile.type === "image/png" ? "PNG" : "JPEG";
            pdf.addImage(dataUrl, format, margin, y, 220, 220, undefined, "MEDIUM");
        } catch (error) {
            console.error("Could not add the selected reference image to the PDF.", error);
        }
    }

    const fileName = `${title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase()}-order.pdf`;
    const blob = pdf.output("blob");
    const file = new File([blob], fileName, { type: "application/pdf" });

    if (navigator.share && (!navigator.canShare || navigator.canShare({ files: [file] }))) {
        try {
            await navigator.share({
                files: [file],
                title: "Annie's Bakes cake order",
                text: `Please attach this PDF cake order to my WhatsApp message.\nView the customer selections: ${ownerLink}`
            });
            window.open(`https://wa.me/${OWNER_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
            return;
        } catch (error) {
            if (error?.name === "AbortError") return;
        }
    }

    pdf.save(fileName);
    window.open(`https://wa.me/${OWNER_WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`, "_blank", "noopener,noreferrer");
};

document.querySelectorAll('input[name="cake-reference"]').forEach((input) => {
    input.addEventListener("change", () => {
        const preview = document.querySelector(`#${input.id}-preview`);
        if (!preview) return;
        if (!input.files || !input.files[0]) {
            preview.removeAttribute("src");
            preview.hidden = true;
            return;
        }
        preview.src = URL.createObjectURL(input.files[0]);
        preview.hidden = false;
    });
});

const orderLinkViewer = document.querySelector("#order-link-viewer");
const orderLinkDetails = document.querySelector("#order-link-details");
const orderLinkClose = document.querySelector("#order-link-close");

if (orderLinkViewer && orderLinkDetails) {
    const hashMatch = window.location.hash.match(/^#order=(.+)$/);
    if (hashMatch) {
        const decodedMessage = decodeOrderLinkData(hashMatch[1]);
        if (decodedMessage) {
            orderLinkDetails.replaceChildren();
            decodedMessage.split("\n").filter((line) => line.trim()).forEach((line) => {
                const item = document.createElement("li");
                item.textContent = line;
                orderLinkDetails.appendChild(item);
            });
            orderLinkViewer.showModal();
        }
    }

    if (orderLinkClose) {
        orderLinkClose.addEventListener("click", () => orderLinkViewer.close());
    }
    orderLinkViewer.addEventListener("click", (event) => {
        if (event.target === orderLinkViewer) orderLinkViewer.close();
    });
}

const orderManagement = document.querySelector("#order-management");
const orderManagementClose = document.querySelector("#order-management-close");
const orderManagementList = document.querySelector("#order-management-list");
const orderStatusFilter = document.querySelector("#order-status-filter");

const renderOrderManagement = () => {
    if (!orderManagementList || !orderStatusFilter) return;
    const selectedStatus = orderStatusFilter.value;
    const orders = loadStoredOrders().filter((order) =>
        selectedStatus === "all" || order.status === selectedStatus
    );
    orderManagementList.replaceChildren();

    if (!orders.length) {
        const empty = document.createElement("p");
        empty.textContent = "No matching orders.";
        orderManagementList.appendChild(empty);
        return;
    }

    orders.forEach((order) => {
        const card = document.createElement("article");
        card.className = "order-management-card";

        const title = document.createElement("h3");
        title.textContent = `${order.id} — ${order.status}`;
        card.appendChild(title);

        const submitted = document.createElement("p");
        submitted.textContent = `Submitted: ${order.submitted}`;
        card.appendChild(submitted);

        const list = document.createElement("ul");
        order.message.split("\n").filter((line) => line.trim()).forEach((line) => {
            const item = document.createElement("li");
            item.textContent = line;
            list.appendChild(item);
        });
        card.appendChild(list);

        const statusLabel = document.createElement("label");
        statusLabel.textContent = "Status: ";
        const statusSelect = document.createElement("select");
        ["new", "confirmed", "completed", "cancelled"].forEach((status) => {
            const option = document.createElement("option");
            option.value = status;
            option.textContent = status.charAt(0).toUpperCase() + status.slice(1);
            option.selected = order.status === status;
            statusSelect.appendChild(option);
        });
        statusSelect.addEventListener("change", () => {
            const updated = loadStoredOrders().map((storedOrder) =>
                storedOrder.id === order.id
                    ? { ...storedOrder, status: statusSelect.value }
                    : storedOrder
            );
            saveStoredOrders(updated);
            renderOrderManagement();
        });
        statusLabel.appendChild(statusSelect);
        card.appendChild(statusLabel);
        orderManagementList.appendChild(card);
    });
};

if (orderManagement) {
    if (window.location.hash === "#admin") {
        renderOrderManagement();
        orderManagement.showModal();
    }
    if (orderManagementClose) {
        orderManagementClose.addEventListener("click", () => orderManagement.close());
    }
    orderManagement.addEventListener("click", (event) => {
        if (event.target === orderManagement) orderManagement.close();
    });
}

if (orderStatusFilter) {
    orderStatusFilter.addEventListener("change", renderOrderManagement);
}

const ownerDashboardLink = document.querySelector(".owner-dashboard-link");
if (ownerDashboardLink) {
    ownerDashboardLink.addEventListener("click", (event) => {
        event.preventDefault();
        if (orderManagement) {
            renderOrderManagement();
            orderManagement.showModal();
        }
    });
}

document.querySelectorAll("select[name$='-topper']").forEach((select) => {
    const detailsId = select.id.replace("-topper", "-topper-details");
    const details = document.querySelector(`#${detailsId}`);
    select.addEventListener("change", () => {
        if (details) details.hidden = select.value !== "Custom topper";
    });
});

if (menuButton && nav) {
    menuButton.addEventListener("click", () => {
        const isOpen = nav.classList.toggle("open");
        menuButton.setAttribute("aria-expanded", String(isOpen));
        menuButton.setAttribute("aria-label", isOpen ? "Close menu" : "Open menu");
    });

    nav.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => {
            nav.classList.remove("open");
            menuButton.setAttribute("aria-expanded", "false");
            menuButton.setAttribute("aria-label", "Open menu");
        });
    });
}

const year = document.querySelector("#year");
if (year) year.textContent = new Date().getFullYear();

const imageViewer = document.querySelector(".image-viewer");
const imageViewerPhoto = document.querySelector(".image-viewer-photo");
const imageViewerClose = document.querySelector(".image-viewer-close");

if (imageViewer && imageViewerPhoto && imageViewerClose) {
    document.querySelectorAll(".banto-image-button").forEach((button) => {
        button.addEventListener("click", () => {
            const thumbnail = button.querySelector("img");
            if (!thumbnail) return;

            imageViewerPhoto.src = thumbnail.src;
            imageViewerPhoto.alt = thumbnail.alt;
            imageViewer.showModal();
        });
    });

    imageViewerClose.addEventListener("click", () => imageViewer.close());
    imageViewer.addEventListener("click", (event) => {
        if (event.target === imageViewer) imageViewer.close();
    });
}

const bantoSize = document.querySelector("#banto-size");
const bantoFlavour = document.querySelector("#banto-flavour");
const bantoFilling = document.querySelector("#banto-filling");
const bantoOrderSummary = document.querySelector("#banto-order-summary");
const bantoTotalLabel = document.querySelector("#banto-total-label");
const bantoTotalValue = document.querySelector("#banto-total-value");
const bantoCakeName = document.querySelector("#banto-cake-name");
const bantoCakeTheme = document.querySelector("#banto-cake-theme");
const bantoCakeReference = document.querySelector("#banto-cake-reference");
const bantoCakeMessage = document.querySelector("#banto-cake-message");
const bantoTopper = document.querySelector("#banto-topper");
const bantoTopperDescription = document.querySelector("#banto-topper-description");

document.querySelectorAll(".creation-button[aria-controls]").forEach((button) => {
    const showcase = document.querySelector(`#${button.getAttribute("aria-controls")}`);
    if (!showcase) return;

    const label = button.querySelector(".button-label");
    const arrow = button.querySelector("span[aria-hidden='true']");
    const viewLabel = label ? label.textContent : "";

    button.addEventListener("click", () => {
        const isOpen = showcase.hidden;

        if (isOpen) {
            document.querySelectorAll(".creation-button[aria-controls]").forEach((otherButton) => {
                if (otherButton === button) return;

                const otherShowcaseId = otherButton.getAttribute("aria-controls");
                const otherShowcase = document.querySelector(`#${otherShowcaseId}`);
                if (!otherShowcase) return;

                otherShowcase.hidden = true;
                otherButton.setAttribute("aria-expanded", "false");
                const otherLabel = otherButton.querySelector(".button-label");
                const otherArrow = otherButton.querySelector("span[aria-hidden='true']");
                if (otherLabel) otherLabel.textContent = otherLabel.textContent.replace(/^Hide /, "View ");
                if (otherArrow) otherArrow.textContent = "↓";
            });
        }

        showcase.hidden = !isOpen;
        button.setAttribute("aria-expanded", String(isOpen));

        if (label) {
            label.textContent = isOpen
                ? `Hide ${viewLabel.replace(/^View /, "")}`
                : viewLabel;
        }
        if (arrow) arrow.textContent = isOpen ? "↑" : "↓";

        if (isOpen) showcase.scrollIntoView({ block: "nearest" });
    });
});

if (bantoSize && bantoFlavour && bantoFilling && bantoOrderSummary && bantoTotalLabel && bantoTotalValue) {
    const updateBantoOrder = () => {
        if (
            !bantoSize.value ||
            !bantoFlavour.value ||
            !bantoFilling.value
        ) {
            bantoOrderSummary.hidden = true;
            return;
        }

        const sizeOption = bantoSize.options[bantoSize.selectedIndex];
        const flavourOption = bantoFlavour.options[bantoFlavour.selectedIndex];
        const fillingOption = bantoFilling.options[bantoFilling.selectedIndex];
        const basePrice = Number(sizeOption.dataset.price);
        const flavourFee = Number(flavourOption.dataset.fee);
        const fillingFee = Number(fillingOption.dataset.fee);

        if (!Number.isFinite(basePrice) || !Number.isFinite(flavourFee) || !Number.isFinite(fillingFee)) {
            console.error("Banto size, flavour, or filling is missing pricing data.");
            bantoOrderSummary.hidden = true;
            return;
        }

        const cakeName = bantoCakeName ? bantoCakeName.value.trim() : "";
        const cakeTheme = bantoCakeTheme ? bantoCakeTheme.value.trim() : "";
        const cakeReferenceName = bantoCakeReference?.files?.[0]?.name;
        generatedOrderFiles.banto = bantoCakeReference?.files?.[0] || null;
        const cakeMessage = bantoCakeMessage ? bantoCakeMessage.value.trim() : "";
        const topperOption = bantoTopper?.options[bantoTopper.selectedIndex];
        const topperFee = Number(topperOption?.dataset.fee || 0);
        const topperDescription = bantoTopperDescription ? bantoTopperDescription.value.trim() : "";
        if (bantoTopper?.value === "Custom topper" && !topperDescription) {
            bantoOrderSummary.hidden = true;
            const bantoPdfButton = document.querySelector("#banto-pdf-button");
            if (bantoPdfButton) bantoPdfButton.hidden = true;
            const bantoLinkButton = document.querySelector("#banto-link-button");
            if (bantoLinkButton) bantoLinkButton.hidden = true;
            return;
        }
        const total = basePrice + flavourFee + fillingFee + (cakeMessage ? 15 : 0) + topperFee;
        const isStartingPrice = sizeOption.dataset.startingPrice === "true";
        const totalDescription = isStartingPrice
            ? `From R${total} (starting price; final price may vary)`
            : `R${total}`;
        const totalLabel = isStartingPrice ? "Estimated total" : "Total";
        const sizeName = sizeOption.textContent.split(" — ")[0].trim();
        const message = [
            "Hi Annie's Bakes, I'd like to order a Banto Cake Box.",
            `Cake size: ${sizeName}`,
            `Flavour: ${flavourOption.textContent}`,
            `Filling for the 5-inch cake: ${fillingOption.textContent}`,
            ...(cakeName ? [`Name and age: ${cakeName}`] : []),
            ...(cakeTheme ? [`Theme: ${cakeTheme}`] : []),
            ...(cakeReferenceName ? [`Cake reference: ${cakeReferenceName}`, "Attach this cake image manually in WhatsApp"] : []),
            ...(cakeMessage ? [`Custom message on cake: ${cakeMessage}`] : []),
            `Custom topper: ${bantoTopper?.value === "Custom topper" ? "Custom topper — R120" : "No custom topper"}`,
            ...(bantoTopper?.value === "Custom topper" ? [`Custom topper description: ${topperDescription}`] : []),
            `${totalLabel}: ${totalDescription}`
        ].join("\n");

        bantoTotalLabel.textContent = totalLabel;
        bantoTotalValue.textContent = totalDescription;
        renderOrderReview(document.querySelector("#banto-order-review"), message.split("\n"));
        generatedOrderMessages.banto = message;
        generatedOrderLinks.banto = buildOwnerOrderLink(message);
        const bantoPdfButton = document.querySelector("#banto-pdf-button");
        if (bantoPdfButton) bantoPdfButton.hidden = false;
        const bantoLinkButton = document.querySelector("#banto-link-button");
        if (bantoLinkButton) bantoLinkButton.hidden = false;
        bantoOrderSummary.hidden = false;
    };

    bantoSize.addEventListener("change", updateBantoOrder);
    bantoFlavour.addEventListener("change", updateBantoOrder);
    bantoFilling.addEventListener("change", updateBantoOrder);
    if (bantoCakeName) bantoCakeName.addEventListener("input", updateBantoOrder);
    if (bantoCakeTheme) bantoCakeTheme.addEventListener("input", updateBantoOrder);
    if (bantoCakeReference) bantoCakeReference.addEventListener("change", updateBantoOrder);
    if (bantoCakeMessage) bantoCakeMessage.addEventListener("input", updateBantoOrder);
    if (bantoTopper) bantoTopper.addEventListener("change", updateBantoOrder);
    if (bantoTopperDescription) bantoTopperDescription.addEventListener("input", updateBantoOrder);
}

document.querySelectorAll(".category-order").forEach((orderForm) => {
    const selects = Array.from(orderForm.querySelectorAll("select"));
    const category = orderForm.dataset.category;

    if (!category) return;
    if (category === "Custom Cake") return;

    const updateCategoryOrder = () => {
        const cakeName = orderForm.querySelector("[name='cake-name']").value.trim();
        const cakeThemeField = orderForm.querySelector("[name='cake-theme']");
        const cakeTheme = cakeThemeField ? cakeThemeField.value.trim() : "";
        const cakeReferenceField = orderForm.querySelector("[name='cake-reference']");
        const cakeReferenceName = cakeReferenceField?.files?.[0]?.name;
        if (cakeReferenceField?.files?.[0]) {
            generatedOrderFiles[orderForm.id] = cakeReferenceField.files[0];
        } else {
            generatedOrderFiles[orderForm.id] = null;
        }
        const cakeMessage = orderForm.querySelector("[name='cake-message']").value.trim();
        const topperField = orderForm.querySelector("[name$='-topper']");
        const topperDescriptionField = orderForm.querySelector("[name='topper-description']");
        const topperDescription = topperDescriptionField ? topperDescriptionField.value.trim() : "";

        const isComplete = selects.every((select) => select.value);

        if (!isComplete || (topperField?.value === "Custom topper" && !topperDescription)) {
            const pdfButton = orderForm.querySelector(".category-pdf-button");
            if (pdfButton) pdfButton.hidden = true;
            const linkButton = orderForm.querySelector(".category-link-button");
            if (linkButton) linkButton.hidden = true;
            return;
        }

        const values = Object.fromEntries(
            selects.map((select) => [select.name.replace(/^(custom|mini|combo)-/, ""), select.value])
        );
        const topperLabel = topperField?.value === "Custom topper"
            ? "Custom topper — R120"
            : "No custom topper";
        const message = [
            `Hi Annie's Bakes, I'd like to order a ${category}.`,
            `Size/option: ${values.size || values.combo || ""}`,
            `Flavour: ${values.flavour}`,
            `Filling: ${values.filling}`,
            ...(cakeName ? [`Name and age: ${cakeName}`] : []),
            ...(cakeTheme ? [`Theme: ${cakeTheme}`] : []),
            ...(cakeReferenceName ? [`Cake reference: ${cakeReferenceName}`, "Attach this cake image manually in WhatsApp"] : []),
            ...(cakeMessage ? [`Custom message on cake: ${cakeMessage}`, "Custom message charge: R15"] : []),
            `Custom topper: ${topperLabel}`,
            ...(topperField?.value === "Custom topper" ? [`Custom topper description: ${topperDescription}`] : [])
        ].join("\n");

        const reviewId = orderForm.id === "cake-combos"
            ? "combo-order-review"
            : `${orderForm.id.replace("-cakes", "")}-order-review`;
        const review = document.querySelector(`#${reviewId}`);
        renderOrderReview(review, message.split("\n"));
        generatedOrderMessages[orderForm.id] = message;
        generatedOrderLinks[orderForm.id] = buildOwnerOrderLink(message);
        const pdfButton = document.querySelector(`#${orderForm.id === "cake-combos" ? "combo" : orderForm.id.replace("-cakes", "")}-pdf-button`);
        if (pdfButton) pdfButton.hidden = false;
        const linkButton = document.querySelector(`#${orderForm.id === "cake-combos" ? "combo" : orderForm.id.replace("-cakes", "")}-link-button`);
        if (linkButton) linkButton.hidden = false;
    };

    selects.forEach((select) => select.addEventListener("change", updateCategoryOrder));
    orderForm.querySelectorAll("[name='cake-name'], [name='cake-theme'], [name='cake-reference'], [name='cake-message'], [name='topper-description']").forEach((field) => {
        field.addEventListener("input", updateCategoryOrder);
        if (field.type === "file") field.addEventListener("change", updateCategoryOrder);
    });
});

const customSize = document.querySelector("#custom-size");
const customFlavour = document.querySelector("#custom-flavour");
const customFilling = document.querySelector("#custom-filling");
const customOrderSummary = document.querySelector("#custom-order-summary");
const customTotalValue = document.querySelector("#custom-total-value");
const customCakeName = document.querySelector("#custom-cake-name");
const customCakeTheme = document.querySelector("#custom-cake-theme");
const customCakeReference = document.querySelector("#custom-cake-reference");
const customCakeMessage = document.querySelector("#custom-cake-message");
const customTopper = document.querySelector("#custom-topper");
const customTopperDescription = document.querySelector("#custom-topper-description");

if (customSize && customFlavour && customFilling && customOrderSummary && customTotalValue) {
    const updateCustomOrder = () => {
        if (
            !customSize.value ||
            !customFlavour.value ||
            !customFilling.value ||
            !customCakeMessage?.value.trim() ||
            (customTopper?.value === "Custom topper" && !customTopperDescription?.value.trim())
        ) {
            customOrderSummary.hidden = true;
            const customPdfButton = document.querySelector("#custom-pdf-button");
            if (customPdfButton) customPdfButton.hidden = true;
            const customLinkButton = document.querySelector("#custom-link-button");
            if (customLinkButton) customLinkButton.hidden = true;
            return;
        }

        const sizeOption = customSize.options[customSize.selectedIndex];
        const flavourOption = customFlavour.options[customFlavour.selectedIndex];
        const fillingOption = customFilling.options[customFilling.selectedIndex];
        const basePrice = Number(sizeOption.dataset.price);
        const flavourFee = Number(flavourOption.dataset.fee);
        const fillingFee = Number(fillingOption.dataset.fee);

        if (!Number.isFinite(basePrice) || !Number.isFinite(flavourFee) || !Number.isFinite(fillingFee)) {
            console.error("Custom cake size, flavour, or filling is missing pricing data.");
            customOrderSummary.hidden = true;
            const customPdfButton = document.querySelector("#custom-pdf-button");
            if (customPdfButton) customPdfButton.hidden = true;
            return;
        }

        const cakeName = customCakeName ? customCakeName.value.trim() : "";
        const cakeTheme = customCakeTheme ? customCakeTheme.value.trim() : "";
        const cakeReferenceName = customCakeReference?.files?.[0]?.name;
        generatedOrderFiles.custom = customCakeReference?.files?.[0] || null;
        const cakeMessage = customCakeMessage ? customCakeMessage.value.trim() : "";
        const topperOption = customTopper?.options[customTopper.selectedIndex];
        const topperFee = Number(topperOption?.dataset.fee || 0);
        const total = basePrice + flavourFee + fillingFee + 15 + topperFee;
        const sizeName = sizeOption.textContent.split(" from ")[0].trim();
        const totalDescription = `From R${total} (starting price; final price may vary)`;
        const message = [
            "Hi Annie's Bakes, I'd like to order a Custom Cake.",
            `Cake size: ${sizeName}`,
            `Flavour: ${flavourOption.textContent}`,
            `Filling: ${fillingOption.textContent}`,
            ...(cakeName ? [`Name and age: ${cakeName}`] : []),
            ...(cakeTheme ? [`Theme: ${cakeTheme}`] : []),
            ...(cakeReferenceName ? [`Cake reference: ${cakeReferenceName}`, "Attach this cake image manually in WhatsApp"] : []),
            `Cake message: ${cakeMessage}`,
            "Custom message charge: R15",
            `Custom topper: ${customTopper?.value === "Custom topper" ? "Custom topper — R120" : "No custom topper"}`,
            ...(customTopper?.value === "Custom topper"
                ? [`Custom topper description: ${customTopperDescription.value.trim()}`]
                : []),
            `Estimated total: ${totalDescription}`
        ].join("\n");

        customTotalValue.textContent = totalDescription;
        customOrderSummary.hidden = false;
        renderOrderReview(document.querySelector("#custom-order-review"), message.split("\n"));
        generatedOrderMessages.custom = message;
        generatedOrderLinks.custom = buildOwnerOrderLink(message);
        const customPdfButton = document.querySelector("#custom-pdf-button");
        if (customPdfButton) customPdfButton.hidden = false;
        const customLinkButton = document.querySelector("#custom-link-button");
        if (customLinkButton) customLinkButton.hidden = false;
    };

    customSize.addEventListener("change", updateCustomOrder);
    customFlavour.addEventListener("change", updateCustomOrder);
    customFilling.addEventListener("change", updateCustomOrder);
    if (customCakeName) customCakeName.addEventListener("input", updateCustomOrder);
    if (customCakeTheme) customCakeTheme.addEventListener("input", updateCustomOrder);
    if (customCakeReference) customCakeReference.addEventListener("change", updateCustomOrder);
    if (customCakeMessage) customCakeMessage.addEventListener("input", updateCustomOrder);
    if (customTopper) customTopper.addEventListener("change", updateCustomOrder);
    if (customTopperDescription) customTopperDescription.addEventListener("input", updateCustomOrder);
}

[
    ["custom-pdf-button", "custom", "Custom Cake"],
    ["banto-pdf-button", "banto", "Banto Cake Box"],
    ["mini-pdf-button", "mini-cakes", "Mini 5-inch Cake"],
    ["combo-pdf-button", "cake-combos", "Cake Combo"]
].forEach(([buttonId, orderKey, title]) => {
    const button = document.querySelector(`#${buttonId}`);
    if (button) {
        button.addEventListener("click", () => shareOrderPdf(orderKey, title));
    }
});

[
    ["custom-link-button", "custom"],
    ["banto-link-button", "banto"],
    ["mini-link-button", "mini-cakes"],
    ["combo-link-button", "cake-combos"]
].forEach(([buttonId, orderKey]) => {
    const button = document.querySelector(`#${buttonId}`);
    if (button) {
        button.addEventListener("click", () => copyOrderLink(orderKey, button));
    }
});