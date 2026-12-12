(function () {
  const query = new URLSearchParams(window.location.search);
  const localFrontend = window.location.port === "5500";
  const localHost = window.location.hostname === "localhost" ? "localhost" : "127.0.0.1";
  const defaultApi = localFrontend
    ? `${window.location.protocol}//${localHost}:8000`
    : window.location.origin;
  const apiBase = (query.get("api") || defaultApi).replace(/\/+$/, "");

  const messages = document.getElementById("messages");
  const form = document.getElementById("chat-form");
  const input = document.getElementById("symptoms-input");
  const sendButton = document.getElementById("send-button");
  const clearButton = document.getElementById("clear-chat");
  const connection = document.getElementById("connection-status");
  const connectionLabel = document.getElementById("connection-label");
  let busy = false;
  let doctorGroupSequence = 0;

  function makeElement(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function scrollToLatest() {
    messages.scrollTop = messages.scrollHeight;
  }

  function createMessage(role, label) {
    const row = makeElement("article", `message ${role}`);
    const avatar = makeElement("div", "message-avatar", role === "user" ? "YOU" : "+");
    avatar.setAttribute("aria-hidden", "true");
    const content = makeElement("div", "message-content");
    const messageLabel = makeElement("div", "message-label", label || (role === "user" ? "You" : "Care assistant"));
    content.appendChild(messageLabel);
    row.appendChild(avatar);
    row.appendChild(content);
    messages.appendChild(row);
    return { row, content };
  }

  function addTextMessage(role, text, label) {
    const message = createMessage(role, label);
    message.content.appendChild(makeElement("div", "bubble", text));
    scrollToLatest();
    return message;
  }

  function addWelcome() {
    const message = createMessage("assistant");
    const intro = makeElement(
      "p",
      "response-intro",
      "Hi, I’m your CareConnect assistant. Tell me what you’ve been experiencing, and I can help assess the reported severity and find relevant care options."
    );
    message.content.appendChild(intro);

    const prompts = makeElement("div", "decision-actions");
    [
      "I have a headache and feel tired",
      "I have a cough and sore throat",
      "I have stomach pain",
    ].forEach(function (prompt) {
      const button = makeElement("button", "decision-button", prompt);
      button.type = "button";
      button.addEventListener("click", function () {
        submitSymptoms(prompt);
      });
      prompts.appendChild(button);
    });
    message.content.appendChild(prompts);
    scrollToLatest();
  }

  function normalizeList(value) {
    if (Array.isArray(value)) return value;
    if (value === null || value === undefined || value === "") return [];
    return [value];
  }

  function renderDoctors(container, doctors) {
    container.appendChild(makeElement("div", "section-caption", "Recommended doctors"));
    if (doctors.length === 0) {
      container.appendChild(makeElement("p", "detail-text", "No matching doctors were found in the directory."));
      return { doctorId: null, doctorName: null, availableCount: 0 };
    }

    const availableDoctors = doctors.filter(function (doctor) {
      return doctor && typeof doctor === "object" &&
        doctor.doctor_id && doctor.available === true;
    });
    const selection = {
      doctorId: availableDoctors.length === 1 ? availableDoctors[0].doctor_id : null,
      doctorName: availableDoctors.length === 1
        ? (availableDoctors[0].name || availableDoctors[0].doctor_name || "Doctor")
        : null,
      availableCount: availableDoctors.length,
      onChange: null,
    };
    if (availableDoctors.length > 1) {
      container.appendChild(makeElement("p", "detail-text", "Choose the doctor you want to book."));
    }

    const list = makeElement("div", "doctor-list");
    const groupName = `doctor-choice-${++doctorGroupSequence}`;
    doctors.forEach(function (doctor) {
      if (!doctor || typeof doctor !== "object") return;
      const name = doctor.name || doctor.doctor_name || "Doctor";
      const speciality = doctor.speciality || doctor.specialty || "Specialist";
      const experience = doctor.experience ? ` · ${doctor.experience} years’ experience` : "";
      const canBook = Boolean(doctor.doctor_id) && doctor.available === true;
      const card = makeElement("div", `doctor-card${canBook ? " selectable" : ""}`);
      const avatar = makeElement("div", "doctor-avatar", name.trim().charAt(0).toUpperCase() || "D");
      avatar.setAttribute("aria-hidden", "true");
      const info = makeElement("div", "doctor-info");
      info.appendChild(makeElement("div", "doctor-name", name));
      info.appendChild(makeElement("div", "doctor-meta", `${speciality}${experience}`));
      card.appendChild(avatar);
      card.appendChild(info);

      if (typeof doctor.available === "boolean") {
        card.appendChild(
          makeElement(
            "span",
            `doctor-availability${doctor.available ? "" : " unavailable"}`,
            doctor.available ? "Available" : "Unavailable"
          )
        );
      } else {
        card.appendChild(
          makeElement("span", "doctor-availability unavailable", "Availability unconfirmed")
        );
      }

      if (doctors.length > 1) {
        const radio = document.createElement("input");
        radio.className = "doctor-radio";
        radio.type = "radio";
        radio.name = groupName;
        radio.value = doctor.doctor_id || "";
        radio.disabled = !canBook;
        radio.checked = canBook && selection.doctorId === doctor.doctor_id;
        radio.setAttribute("aria-label", `Select ${name}`);
        radio.addEventListener("change", function () {
          if (!radio.checked) return;
          selection.doctorId = doctor.doctor_id;
          selection.doctorName = name;
          list.querySelectorAll(".doctor-card").forEach(function (doctorCard) {
            doctorCard.classList.remove("selected");
          });
          card.classList.add("selected");
          if (selection.onChange) selection.onChange();
        });
        card.appendChild(radio);
        card.addEventListener("click", function (event) {
          if (!radio.disabled && event.target !== radio) {
            radio.checked = true;
            radio.dispatchEvent(new Event("change", { bubbles: true }));
          }
        });
      } else if (canBook) {
        card.classList.add("selected");
      }

      if (canBook && selection.doctorId === doctor.doctor_id) {
        card.classList.add("selected");
      }
      list.appendChild(card);
    });
    container.appendChild(list);
    return selection;
  }

  function bookingSucceeded(value) {
    return value && typeof value === "object" &&
      String(value.status || "").toLowerCase() === "success";
  }

  function renderBookingResult(container, value) {
    const success = bookingSucceeded(value);
    const result = value && typeof value === "object" ? value : {};
    const details = result.details && typeof result.details === "object" ? result.details : {};
    const failed = result.status === "failed" ||
      (typeof value === "string" && /declin|no doctor/i.test(value));
    const box = makeElement("section", `booking-result${success ? " success" : failed ? " failed" : ""}`);
    box.setAttribute("role", "status");

    const heading = makeElement("div", "booking-result-heading");
    heading.appendChild(
      makeElement("span", "booking-result-icon", success ? "✓" : failed ? "!" : "•")
    );
    heading.appendChild(
      makeElement(
        "strong",
        "",
        success ? "Appointment confirmed" : failed ? "Booking not completed" : "Booking update"
      )
    );
    box.appendChild(heading);

    if (success) {
      const doctorName = details.doctor_name || "your selected doctor";
      box.appendChild(
        makeElement("p", "booking-result-message", `Your appointment with ${doctorName} has been booked.`)
      );
      const detailList = makeElement("div", "booking-detail-list");
      if (details.slot_date) {
        const date = makeElement("div", "booking-detail");
        date.appendChild(makeElement("span", "booking-detail-label", "DATE"));
        date.appendChild(makeElement("strong", "", details.slot_date));
        detailList.appendChild(date);
      }
      if (details.slot_time) {
        const time = makeElement("div", "booking-detail");
        time.appendChild(makeElement("span", "booking-detail-label", "TIME"));
        time.appendChild(makeElement("strong", "", details.slot_time));
        detailList.appendChild(time);
      }
      if (detailList.childElementCount > 0) box.appendChild(detailList);
    } else {
      const message = typeof value === "string"
        ? value
        : result.message || result.output || "Please try again or choose another doctor.";
      box.appendChild(makeElement("p", "booking-result-message", message));
    }

    container.appendChild(box);
  }

  function renderResponse(data, symptoms) {
    const message = createMessage("assistant");
    const card = makeElement("div", "response-card");
    const severity = data && data.severity && typeof data.severity === "object"
      ? data.severity
      : { severity: data && data.severity };
    const severityName = severity.severity || "Assessment";
    const severityClass = String(severityName).toLowerCase();

    const severityRow = makeElement("div", "severity-row");
    severityRow.appendChild(makeElement("span", "severity-label", "Reported severity"));
    severityRow.appendChild(
      makeElement("span", `severity-badge ${severityClass}`, severityName)
    );
    card.appendChild(severityRow);

    if (severity.risk_reason) {
      card.appendChild(makeElement("p", "detail-text", severity.risk_reason));
    }

    const specialists = normalizeList(data.recommended_specialists);
    if (specialists.length) {
      card.appendChild(
        makeElement("p", "specialist-line", `Suggested care: ${specialists.join(", ")}`)
      );
    }

    const successfulBooking = bookingSucceeded(data.booking_status);
    const recommendedDoctors = normalizeList(data.recommended_doctors);
    const selection = successfulBooking
      ? { doctorId: null, doctorName: null, availableCount: 0, onChange: null }
      : renderDoctors(card, recommendedDoctors);

    if (data.next_step) {
      card.appendChild(makeElement("p", "next-step", data.next_step));
      const actions = makeElement("div", "decision-actions");
      const bookButton = makeElement("button", "decision-button primary", "Yes, request booking");
      const declineButton = makeElement("button", "decision-button", "Not now");
      bookButton.type = "button";
      declineButton.type = "button";
      bookButton.disabled = selection.availableCount > 1 && !selection.doctorId;
      selection.onChange = function () {
        bookButton.disabled = selection.availableCount > 1 && !selection.doctorId;
      };
      bookButton.addEventListener("click", function () {
        answerBookingPrompt(actions, symptoms, true, selection);
      });
      declineButton.addEventListener("click", function () {
        answerBookingPrompt(actions, symptoms, false, selection);
      });
      actions.appendChild(bookButton);
      actions.appendChild(declineButton);
      card.appendChild(actions);
    } else if (
      !successfulBooking &&
      selection.availableCount > 0 &&
      (severityClass === "mild" || severityClass === "moderate" ||
        (severityClass === "severe" && data.booking_status && data.booking_status.status === "failed"))
    ) {
      const actions = makeElement("div", "decision-actions");
      const buttonLabel = selection.availableCount > 1 ? "Book selected doctor" : "Book appointment";
      const bookButton = makeElement("button", "decision-button primary", buttonLabel);
      bookButton.type = "button";
      bookButton.disabled = selection.availableCount > 1 && !selection.doctorId;
      selection.onChange = function () {
        bookButton.disabled = selection.availableCount > 1 && !selection.doctorId;
      };
      bookButton.addEventListener("click", function () {
        answerBookingPrompt(actions, symptoms, true, selection);
      });
      actions.appendChild(bookButton);
      card.appendChild(actions);
    }

    if (data.booking_status !== undefined) {
      renderBookingResult(card, data.booking_status);
    }

    message.content.appendChild(card);
    scrollToLatest();
  }

  function addTypingIndicator() {
    const message = createMessage("assistant", "Care assistant is thinking");
    const bubble = makeElement("div", "bubble typing");
    bubble.setAttribute("aria-label", "Loading response");
    for (let index = 0; index < 3; index += 1) {
      bubble.appendChild(document.createElement("span"));
    }
    message.content.appendChild(bubble);
    scrollToLatest();
    return message.row;
  }

  function setBusy(value) {
    busy = value;
    sendButton.disabled = value;
    input.disabled = value;
    sendButton.querySelector("span").textContent = value ? "Sending…" : "Send";
  }

  async function requestChat(symptoms, bookChoice, doctorId) {
    const payload = { symptoms: symptoms };
    if (bookChoice !== undefined) payload.book = bookChoice;
    if (doctorId) payload.doctor_id = doctorId;
    const response = await fetch(`${apiBase}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    let data;
    try {
      data = await response.json();
    } catch (error) {
      throw new Error(`The backend returned an unreadable response (HTTP ${response.status}).`);
    }
    if (!response.ok) {
      const detail = data && data.detail ? data.detail : `The request failed (HTTP ${response.status}).`;
      throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
    }
    return data;
  }

  async function submitSymptoms(symptoms) {
    const cleanSymptoms = symptoms.trim();
    if (!cleanSymptoms || busy) return;

    addTextMessage("user", cleanSymptoms);
    input.value = "";
    setBusy(true);
    const typing = addTypingIndicator();
    try {
      const data = await requestChat(cleanSymptoms);
      typing.remove();
      renderResponse(data, cleanSymptoms);
      connection.classList.remove("offline");
      connectionLabel.textContent = "Assistant connected";
    } catch (error) {
      typing.remove();
      addTextMessage(
        "assistant",
        `I couldn’t reach the chatbot service. ${error.message}\n\nCheck that the backend is running and that its API URL is correct.`
      );
      connection.classList.add("offline");
      connectionLabel.textContent = "Backend unavailable";
    } finally {
      setBusy(false);
      input.focus();
    }
  }

  async function answerBookingPrompt(actions, symptoms, shouldBook, selection) {
    if (busy) return;
    actions.querySelectorAll("button").forEach(function (button) {
      button.disabled = true;
    });
    const doctorName = selection && selection.doctorName;
    const userMessage = shouldBook
      ? doctorName
        ? `Please book an appointment with ${doctorName}.`
        : "Yes, please request an appointment."
      : "No, not right now.";
    addTextMessage("user", userMessage);
    setBusy(true);
    const typing = addTypingIndicator();
    let retryable = false;
    try {
      const data = await requestChat(
        symptoms,
        shouldBook,
        shouldBook && selection ? selection.doctorId : undefined
      );
      typing.remove();
      const bookingResult = data.booking_status !== undefined
        ? data.booking_status
        : data;
      const message = createMessage("assistant");
      renderBookingResult(message.content, bookingResult);
      scrollToLatest();
      retryable = shouldBook && bookingResult &&
        typeof bookingResult === "object" &&
        bookingResult.status === "failed" &&
        selection && selection.availableCount > 0;
    } catch (error) {
      typing.remove();
      addTextMessage(
        "assistant",
        `I couldn’t complete that request. ${error.message}\n\nPlease check the backend connection and try again.`
      );
      connection.classList.add("offline");
      connectionLabel.textContent = "Backend unavailable";
    } finally {
      setBusy(false);
      if (retryable) {
        actions.querySelectorAll("button").forEach(function (button) {
          button.disabled = false;
        });
      }
      input.focus();
    }
  }

  async function checkConnection() {
    try {
      const response = await fetch(`${apiBase}/`);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      connection.classList.remove("offline");
      connectionLabel.textContent = "Assistant connected";
    } catch (error) {
      connection.classList.add("offline");
      connectionLabel.textContent = "Backend unavailable";
    }
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    submitSymptoms(input.value);
  });

  input.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });

  clearButton.addEventListener("click", function () {
    if (busy) return;
    messages.replaceChildren();
    addWelcome();
    input.focus();
  });

  addWelcome();
  checkConnection();
})();
