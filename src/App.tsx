// @ts-nocheck
import React, { useState, useEffect, useRef } from 'react';

// --- STT & TTS CONFIGURATION ---
let currentTTSAudio = null;

const speakText = (text, onEndCallback = null) => {
  if (currentTTSAudio) {
    currentTTSAudio.pause();
    currentTTSAudio = null;
  }
  const url = `https://translate.google.com/translate_tts?ie=UTF-8&q=${encodeURIComponent(text)}&tl=vi&client=tw-ob`;
  currentTTSAudio = new Audio(url);
  currentTTSAudio.play().catch(e => console.warn("Audio play blocked:", e));
  
  if (onEndCallback) {
    currentTTSAudio.onended = onEndCallback;
  }
};

const apiKey = "";

const evaluateWithGemini = async (currentSentence, spokenText, prompts, currentPromptIndex) => {
  const promptsText = prompts.map((p, i) => `[Index ${i}]: ${p.question}`).join('\n');
  
  const payload = {
    systemInstruction: {
      parts: [{ text: `Bạn là cô giáo mầm non. Trẻ đang chơi trò 'mở rộng câu'. Nhiệm vụ của bạn là kiểm tra xem câu trẻ vừa nói có phát triển ý nghĩa logic từ câu cũ không, và quyết định câu hỏi tiếp theo cần hỏi để tránh lặp lại.

Dữ liệu:
- Câu hiện tại (ĐÃ CỐ ĐỊNH, KHÔNG ĐƯỢC SỬA): "${currentSentence}"
- Câu trẻ nói (do máy nghe STT): "${spokenText}"
- Danh sách câu hỏi gợi ý:
${promptsText}

Luật đánh giá:
1. Kiểm tra Ngữ nghĩa: Câu trẻ nói phải có ý nghĩa hợp lý, đúng logic ngữ pháp. Máy nghe STT hay bị nhầm (VD: "ngủ trên bàn" thành "ngủ ngắn chân dài"). Nếu vô nghĩa, sai logic, hoặc lạc đề: isValid = false. Ghi feedback nhắc bé nói lại. nextQuestionIndex giữ nguyên là ${currentPromptIndex}.
2. Bảo vệ từ gốc (RẤT QUAN TRỌNG): Nếu câu hợp lý, isValid = true. Ghi lại câu hoàn chỉnh vào correctedSentence với nguyên tắc: BẮT BUỘC GIỮ NGUYÊN 100% TỪ VỰNG VÀ THỨ TỰ CỦA "Câu hiện tại". Bạn chỉ được phép lấy phần ý trẻ mới thêm vào (sau khi đã sửa lỗi STT) để ghép vào trước hoặc sau "Câu hiện tại". Tuyệt đối không thay từ, không thêm bớt (đang/thì/là), không đổi thành từ đồng nghĩa ở phần gốc.
   -> Ví dụ: Câu hiện tại là "Con mèo ngủ". Trẻ nói: "Chú mèo đang ngủ trên giường". -> correctedSentence BẮT BUỘC là: "Con mèo ngủ trên giường".
3. Tránh lặp câu hỏi: Đọc correctedSentence xem ĐÃ chứa ý trả lời cho câu hỏi nào. Tìm câu hỏi ĐẦU TIÊN (theo thứ tự Index) mà trẻ CHƯA trả lời. Trả về Index đó (nextQuestionIndex). Nếu đã trả lời hết, trả về -1.` }]
    },
    contents: [{
      parts: [{ text: `Câu gốc: "${currentSentence}"\nCâu STT nghe được: "${spokenText}"` }]
    }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: {
        type: "OBJECT",
        properties: {
          isValid: { type: "BOOLEAN" },
          feedback: { type: "STRING" },
          correctedSentence: { type: "STRING", description: "Bắt buộc chứa chính xác 100% Câu hiện tại, chỉ thêm ý mới." },
          nextQuestionIndex: { type: "INTEGER" }
        },
        required: ["isValid", "feedback", "correctedSentence", "nextQuestionIndex"]
      }
    }
  };

  const delays = [1000, 2000, 4000, 8000, 16000];
  for (let i = 0; i < delays.length + 1; i++) {
    try {
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-09-2025:generateContent?key=${apiKey}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error(`HTTP error! status: ${res.status}`);
      const data = await res.json();
      return JSON.parse(data.candidates[0].content.parts[0].text);
    } catch (error) {
      if (i === delays.length) throw error;
      await new Promise(resolve => setTimeout(resolve, delays[i]));
    }
  }
};

// --- GAME DATA ---
const LEVELS = [
  {
    id: 1,
    baseSentence: "Con mèo ngủ",
    prompts: [
      { question: "Con mèo ngủ ở đâu nhỉ?", hint: "Ví dụ: trên giường, trong giỏ, ngoài sân..." },
      { question: "Vì sao con mèo lại ngủ?", hint: "Ví dụ: vì nó mệt, vì buồn ngủ, vì trời mưa..." }
    ]
  },
  {
    id: 2,
    baseSentence: "Hiệp sĩ cưỡi ngựa",
    prompts: [
      { question: "Hiệp sĩ cưỡi ngựa đi đâu thế?", hint: "Ví dụ: vào rừng, tới lâu đài..." },
      { question: "Hiệp sĩ cưỡi con ngựa màu gì?", hint: "Ví dụ: ngựa trắng, ngựa đen..." }
    ]
  },
  {
    id: 3,
    baseSentence: "Mẹ nấu ăn",
    prompts: [
      { question: "Mẹ nấu ăn cho ai?", hint: "Ví dụ: cho cả nhà, cho bé..." },
      { question: "Mẹ nấu ăn lúc nào?", hint: "Ví dụ: buổi sáng, buổi tối..." }
    ]
  }
];

export default function SentenceExpanderGame() {
  const [gameState, setGameState] = useState('welcome'); // welcome, playing, finished
  const [currentLevelIndex, setCurrentLevelIndex] = useState(0);
  const [promptIndex, setPromptIndex] = useState(0);
  
  // The sentence that keeps growing
  const [currentSentence, setCurrentSentence] = useState("");
  
  const [isListening, setIsListening] = useState(false);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [showConfetti, setShowConfetti] = useState(false);
  const [welcomeError, setWelcomeError] = useState("");

  // Refs for STT to avoid stale closures
  const recognitionRef = useRef(null);
  const currentSentenceRef = useRef("");
  const currentLevelIndexRef = useRef(0);
  const promptIndexRef = useRef(0);
  
  useEffect(() => {
    currentSentenceRef.current = currentSentence;
  }, [currentSentence]);

  useEffect(() => {
    currentLevelIndexRef.current = currentLevelIndex;
  }, [currentLevelIndex]);

  useEffect(() => {
    promptIndexRef.current = promptIndex;
  }, [promptIndex]);

  // --- AUDIO PERMISSION ON START ---
  const handleStart = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach(track => track.stop()); // Stop immediately, just needed permission
      setGameState('playing');
      startLevel(0);
    } catch (err) {
      setWelcomeError("Cô Cún cần micro để nghe bé nói nhé! Bé hãy tải lại trang (F5) và nhấn Cho phép (Allow) Micro nha.");
    }
  };

  const startLevel = (index) => {
    const level = LEVELS[index];
    setCurrentLevelIndex(index);
    setPromptIndex(0);
    setCurrentSentence(level.baseSentence);
    setTranscript("");
    setFeedbackMsg("");
    
    speakText(`Chúng ta bắt đầu với câu: ${level.baseSentence}. ${level.prompts[0].question}`);
  };

  // --- SPEECH RECOGNITION SETUP ---
  useEffect(() => {
    if (!('webkitSpeechRecognition' in window) && !('SpeechRecognition' in window)) {
      setFeedbackMsg("Trình duyệt không hỗ trợ nhận diện giọng nói. Hãy dùng Google Chrome nhé!");
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    recognitionRef.current = new SpeechRecognition();
    recognitionRef.current.continuous = false;
    recognitionRef.current.interimResults = true;
    recognitionRef.current.lang = 'vi-VN';

    recognitionRef.current.onstart = () => {
      setIsListening(true);
      setTranscript("");
    };

    recognitionRef.current.onresult = (event) => {
      let finalTranscript = '';
      for (let i = event.resultIndex; i < event.results.length; ++i) {
        if (event.results[i].isFinal) {
          finalTranscript += event.results[i][0].transcript;
        }
      }
      if (finalTranscript) {
        handleSpeechResult(finalTranscript.trim());
      }
    };

    recognitionRef.current.onerror = (event) => {
      console.error("STT Error:", event.error);
      setIsListening(false);
      if (event.error === 'no-speech') {
        setFeedbackMsg("Cô Cún chưa nghe rõ. Bé nói to lên nhé!");
        speakText("Cô Cún chưa nghe rõ. Bé bấm micro và nói to lên nhé!");
      }
    };

    recognitionRef.current.onend = () => {
      setIsListening(false);
    };

    return () => {
      if (recognitionRef.current) recognitionRef.current.abort();
    };
  }, []);

  const toggleListen = () => {
    if (isEvaluating) return;
    if (isListening) {
      recognitionRef.current.stop();
    } else {
      if (currentTTSAudio) currentTTSAudio.pause(); // Stop AI talking when user starts speaking
      setFeedbackMsg("");
      recognitionRef.current.start();
    }
  };

  // --- EVALUATION LOGIC ---
  const handleSpeechResult = async (spokenText) => {
    setTranscript(spokenText);
    
    // Kiểm tra độ dài cơ bản trước để tiết kiệm thời gian
    const spokenWords = spokenText.trim().split(/\s+/);
    const currentWords = currentSentenceRef.current.trim().split(/\s+/);
    
    if (spokenWords.length <= currentWords.length) {
      setFeedbackMsg("Câu này chưa dài hơn câu cũ rồi. Bé thử thêm từ vào nhé!");
      speakText("Câu này chưa dài hơn câu cũ rồi. Bé thử thêm từ vào nhé!");
      return;
    }

    setIsEvaluating(true);
    setFeedbackMsg("🤔 Cô Cún đang phân tích ý nghĩa câu nói...");

    try {
      const level = LEVELS[currentLevelIndexRef.current];
      // Gửi câu nói lên AI để đánh giá tính hợp lý và kiểm tra ý đã trả lời
      const aiResult = await evaluateWithGemini(currentSentenceRef.current, spokenText, level.prompts, promptIndexRef.current);
      
      if (aiResult.isValid && aiResult.correctedSentence) {
        // Viết hoa chữ cái đầu cho chuẩn tả
        let finalSentence = aiResult.correctedSentence;
        finalSentence = finalSentence.charAt(0).toUpperCase() + finalSentence.slice(1);
        handleSuccess(finalSentence, aiResult.nextQuestionIndex, aiResult.feedback);
      } else {
        setFeedbackMsg(aiResult.feedback);
        speakText(aiResult.feedback);
      }
    } catch (error) {
      console.error("AI Evaluation failed:", error);
      setFeedbackMsg("Đường truyền đang chậm, bé chịu khó đọc lại giúp Cô Cún nhé!");
      speakText("Đường truyền đang chậm, bé chịu khó đọc lại giúp Cô Cún nhé!");
    } finally {
      setIsEvaluating(false);
    }
  };

  const handleSuccess = (newSentence, nextQuestionIndex, aiFeedback) => {
    setCurrentSentence(newSentence);
    triggerConfetti();
    
    const currentIdx = currentLevelIndexRef.current;
    const level = LEVELS[currentIdx];

    if (nextQuestionIndex === -1 || nextQuestionIndex >= level.prompts.length) {
      // Finished this level
      setFeedbackMsg(aiFeedback + " Câu của bé dài và đủ ý quá!");
      speakText(aiFeedback + " Câu của bé dài và đủ ý quá! Chúng ta sang câu tiếp theo nhé.", () => {
        setTimeout(() => {
          if (currentIdx + 1 < LEVELS.length) {
            startLevel(currentIdx + 1);
          } else {
            setGameState('finished');
            speakText("Hoan hô! Bé đã xuất sắc hoàn thành trò chơi xây lâu đài câu chữ!");
          }
        }, 1500);
      });
    } else {
      // Move to appropriate next prompt
      setPromptIndex(nextQuestionIndex);
      setFeedbackMsg(aiFeedback);
      speakText(`${aiFeedback} ${level.prompts[nextQuestionIndex].question}`);
    }
  };

  const triggerConfetti = () => {
    setShowConfetti(true);
    // Play success sound
    const audio = new Audio("https://www.soundjay.com/misc/sounds/magic-chime-01.mp3");
    audio.play().catch(() => {});
    setTimeout(() => setShowConfetti(false), 3000);
  };

  const handleSkip = () => {
    const level = LEVELS[currentLevelIndex];
    speakText(`Cô Cún gợi ý nhé: ${level.prompts[promptIndex].hint}`);
    setFeedbackMsg(`Gợi ý: ${level.prompts[promptIndex].hint}`);
  };

  // --- RENDERERS ---
  const renderConfetti = () => {
    if (!showConfetti) return null;
    return (
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-50">
        {[...Array(30)].map((_, i) => (
          <div
            key={i}
            className="absolute w-3 h-3 rounded-full animate-[fall_3s_ease-in-out_forwards]"
            style={{
              left: `${Math.random() * 100}%`,
              top: `-5%`,
              backgroundColor: ['#f43f5e', '#3b82f6', '#10b981', '#f59e0b', '#8b5cf6'][Math.floor(Math.random() * 5)],
              animationDelay: `${Math.random() * 0.5}s`,
            }}
          />
        ))}
      </div>
    );
  };

  if (gameState === 'welcome') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-sky-200 to-indigo-300 flex flex-col items-center justify-center p-6 font-sans">
        <div className="bg-white/40 backdrop-blur-xl p-8 rounded-3xl shadow-2xl max-w-lg w-full text-center border border-white/50">
          <div className="text-8xl mb-4 animate-bounce">🚂</div>
          <h1 className="text-4xl font-extrabold text-indigo-800 mb-4 drop-shadow-sm">Đoàn Tàu Câu Chữ</h1>
          <p className="text-lg text-indigo-900 mb-8 font-medium">
            Cùng Cô Cún ghép những từ nhỏ thành câu siêu dài và siêu hay nhé!
          </p>
          {welcomeError && (
            <p className="text-red-600 font-bold mb-4 animate-pulse">{welcomeError}</p>
          )}
          <button 
            onClick={handleStart}
            className="w-full py-4 bg-gradient-to-r from-emerald-400 to-teal-500 hover:from-emerald-500 hover:to-teal-600 text-white text-2xl font-bold rounded-2xl shadow-lg transform transition active:scale-95"
          >
            Bắt Đầu Chơi Ngay! 🚀
          </button>
        </div>
      </div>
    );
  }

  if (gameState === 'finished') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-amber-100 to-orange-200 flex flex-col items-center justify-center p-6">
        {renderConfetti()}
        <div className="bg-white/60 backdrop-blur-xl p-10 rounded-3xl shadow-2xl max-w-lg w-full text-center">
          <div className="text-8xl mb-4 animate-pulse">🏆</div>
          <h1 className="text-4xl font-extrabold text-orange-600 mb-4">Tuyệt Vời!</h1>
          <p className="text-xl text-orange-800 mb-8">Bé đã biết cách nối thành những câu rất dài và rõ nghĩa rồi đấy!</p>
          <button 
            onClick={() => { setGameState('welcome'); setCurrentLevelIndex(0); }}
            className="px-8 py-3 bg-orange-500 hover:bg-orange-600 text-white text-xl font-bold rounded-2xl shadow-md transition active:scale-95"
          >
            Chơi lại từ đầu 🔄
          </button>
        </div>
      </div>
    );
  }

  const level = LEVELS[currentLevelIndex];
  const currentPrompt = level.prompts[promptIndex];

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-purple-100 flex flex-col items-center p-4 md:p-8 font-sans relative overflow-hidden">
      <style dangerouslySetInnerHTML={{__html: `
        @keyframes fall {
          0% { transform: translateY(0) rotate(0deg); opacity: 1; }
          100% { transform: translateY(100vh) rotate(720deg); opacity: 0; }
        }
        @keyframes ripple {
          0% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0.4); }
          70% { box-shadow: 0 0 0 30px rgba(239, 68, 68, 0); }
          100% { box-shadow: 0 0 0 0 rgba(239, 68, 68, 0); }
        }
      `}} />
      
      {renderConfetti()}

      {/* Header Info */}
      <div className="w-full max-w-4xl flex justify-between items-center mb-6">
        <div className="px-4 py-2 bg-white/50 backdrop-blur-sm rounded-full text-indigo-800 font-bold shadow-sm">
          Thử thách: {currentLevelIndex + 1} / {LEVELS.length}
        </div>
        <div className="px-4 py-2 bg-yellow-100 text-yellow-700 font-bold rounded-full shadow-sm">
          Cấp độ dài: {promptIndex + 1}
        </div>
      </div>

      {/* AI Teacher Avatar & Prompt */}
      <div className="max-w-4xl w-full flex items-end gap-4 mb-8">
        <div className="text-7xl drop-shadow-lg">🐶</div>
        <div className="bg-white p-5 rounded-3xl rounded-bl-none shadow-xl border-2 border-indigo-100 flex-1 relative">
          <button 
            onClick={() => speakText(currentPrompt.question)}
            className="absolute -top-3 -right-3 w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center text-white shadow-md hover:bg-blue-600 transition"
          >
            🔊
          </button>
          <p className="text-2xl text-indigo-900 font-bold leading-relaxed">
            {currentPrompt.question}
          </p>
          {feedbackMsg && (
            <p className={`mt-3 text-lg font-medium animate-pulse ${feedbackMsg.includes("Tuyệt") || feedbackMsg.includes("Giỏi") ? "text-green-600" : "text-amber-600"}`}>
              {feedbackMsg}
            </p>
          )}
        </div>
      </div>

      {/* Visual Sentence Builder (The Train) */}
      <div className="w-full max-w-4xl bg-white/40 backdrop-blur-md p-6 rounded-3xl shadow-inner mb-8 min-h-[160px] flex flex-wrap content-start items-center gap-2 border-2 border-dashed border-indigo-200">
        {currentSentence.split(" ").map((word, idx) => (
          <div 
            key={idx} 
            className="px-4 py-3 bg-gradient-to-b from-indigo-500 to-purple-600 text-white text-3xl font-extrabold rounded-xl shadow-md transform transition hover:scale-105"
          >
            {word}
          </div>
        ))}
        {/* Placeholder for next words */}
        <div className="px-6 py-3 bg-white/50 border-2 border-dashed border-gray-400 text-gray-400 text-3xl font-bold rounded-xl animate-pulse">
          + ...
        </div>
      </div>

      {/* Transcript Display (What the kid said) */}
      <div className="h-16 mb-4 text-center">
        {transcript && (
          <p className="text-xl text-gray-700 italic bg-white/60 px-6 py-2 rounded-full inline-block">
            "{transcript}"
          </p>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-col items-center gap-6">
        <button
          onPointerDown={toggleListen}
          onPointerUp={toggleListen}
          onPointerLeave={() => isListening && toggleListen()}
          disabled={isEvaluating}
          className={`w-32 h-32 rounded-full flex items-center justify-center text-6xl shadow-2xl transition-all select-none touch-none
            ${isEvaluating ? 'bg-gray-400 cursor-not-allowed scale-95' : 
              isListening 
              ? 'bg-red-500 text-white scale-110' 
              : 'bg-gradient-to-tr from-emerald-400 to-teal-400 text-white hover:scale-105'
            }
          `}
          style={isListening && !isEvaluating ? { animation: 'ripple 1.5s infinite' } : {}}
        >
          {isEvaluating ? '⏳' : '🎙️'}
        </button>
        <p className="text-gray-600 font-medium text-lg">
          {isEvaluating ? "Cô Cún đang suy nghĩ..." :
           isListening ? "Đang nghe bé nói... (Thả tay ra khi nói xong)" : "Nhấn giữ Micro và đọc câu dài hơn nhé!"}
        </p>

        <button 
          onClick={handleSkip}
          className="text-indigo-600 underline font-medium hover:text-indigo-800"
        >
          Bé chưa nghĩ ra? Xem gợi ý nhé!
        </button>
      </div>

    </div>
  );
}