# Máy chủ giọng đọc tiếng Việt cho Vienthao

Một máy chủ nhỏ chạy trên máy bạn, giả giao diện OpenAI `/v1/audio/speech`. Vienthao gọi vào đó để đọc lời dẫn khi xuất video, không cần khóa API, không tốn tiền.

- Giọng mặc định: [Piper](https://github.com/OHF-Voice/piper1-gpl) `vi_VN-vais1000-medium`. Chạy ngay trên máy, không cần mạng, chữ không gửi đi đâu. Giấy phép giọng: CC BY 4.0 (bộ dữ liệu VAIS-1000, ghi nguồn nếu công bố).
- Giọng trực tuyến (tuỳ chọn): đặt Voice là `hoaimy` hoặc `namminh`, dùng dịch vụ đọc của Microsoft Edge qua `edge-tts`. Nghe hay hơn, nhưng dịch vụ hay từ chối khi gọi liên tục (thử 25 câu: hỏng 6 câu và rất chậm), chỉ nên dùng cho video ngắn. Chữ sẽ được gửi tới Microsoft.
- Chỉ lắng nghe ở `127.0.0.1:8880`, nên chỉ máy này gọi được.

## Cài đặt (Windows, một lần)

Cần Python (đã thử với 3.12). Trong thư mục này:

```bat
python -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements.txt
mkdir voices
curl.exe -L -o voices\vi_VN-vais1000-medium.onnx.json https://huggingface.co/rhasspy/piper-voices/resolve/main/vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx.json
curl.exe -L -o voices\vi_VN-vais1000-medium.onnx https://huggingface.co/rhasspy/piper-voices/resolve/main/vi/vi_VN/vais1000/medium/vi_VN-vais1000-medium.onnx
```

Dùng `curl.exe` của Windows (không phải `python -m piper.download_voices`) vì nó tin kho chứng chỉ của Windows; Python tự tải có thể báo lỗi chứng chỉ trên mạng công ty.

## Dùng

1. Bấm đôi `chay.bat`, giữ cửa sổ đen mở trong lúc xuất video.
2. Trong Vienthao, mở **Settings**:
   - Thẻ **Your own server**: Base URL `http://127.0.0.1:8880/v1`, Server speaks **OpenAI**, API key để trống.
   - Thẻ **Voice-over**: Provider **Your own server**, Voice `alloy`, Model `tts-1`. Bấm Play để nghe thử.
3. Mở một hướng dẫn, **Export**, tab **Video**, mục **Audio** chọn **Narrated**.

Giọng đọc đúng chữ trong từng bước, nên sửa lời dẫn trước thì tiếng cũng đổi theo.

## Ghi chú kỹ thuật

- Tên giọng nào ngoài `hoaimy`/`namminh` cũng dùng giọng Piper (nên giá trị mặc định `alloy` của Vienthao chạy được ngay).
- Trả về WAV (Piper) hoặc MP3 (giọng trực tuyến); Vienthao giải mã được cả hai.
- Nhật ký chỉ ghi trạng thái, không ghi nội dung văn bản.
