# Hiểu Thêm Về App Store Review Guidelines: Những Điểm Nhạy Cảm Dễ Bị Từ Chối Khi Đưa App Lên App Store

Nếu bạn đang chuyển một web app hoặc PWA sang iOS, **bị reject App Store** thường không xảy ra vì app không mở được, mà vì app chưa đáp ứng tinh thần của **App Store Review Guidelines**: reviewer thấy một wrapper web thiếu trải nghiệm native (Guideline 4.2), nút đăng nhập chưa đúng luật (Guideline 4.8), hoặc quyền lợi số được bán qua kênh không phải Apple In-App Purchase (Guideline 3.1.1). Bài viết này đi thẳng vào những điểm nhạy cảm đó — kèm cách chuẩn bị kiến trúc ngay từ đầu để không phải đập đi xây lại khi đưa app lên App Store.

> **Tóm tắt nhanh cho developer bận rộn**
>
> - **Guideline 4.2:** PWA/web wrapper phải có giá trị vượt ra ngoài một trang web đóng gói — tính năng, nội dung và giao diện phải “ra chất app”.
> - **Giai đoạn đầu:** cho chạy chế độ khách cục bộ (guest) càng sớm càng tốt; đừng bắt đăng nhập nếu app chưa cần tài khoản.
> - **Guideline 4.8:** trên iOS, nếu có Google Sign-In cho tài khoản chính thì phải kèm Sign in with Apple tương đương.
> - **Guideline 3.1.1:** quyền lợi số mở khóa trong app iOS phải dùng Apple In-App Purchase (StoreKit) thay vì điều hướng sang thanh toán web/Polar.
> - **Cách làm bền:** dựng lớp adapter mỏng `AuthService` và `PurchaseService` tách khỏi logic chính, để sau này nối Sign in with Apple và StoreKit mà không phá vỡ giao diện gốc.

## App Store Review Guidelines là gì và reviewer thực sự nhìn vào điều gì?

App Store Review Guidelines là bộ quy tắc Apple dùng để xét duyệt ứng dụng trước khi phát hành. Điểm hay bị hiểu sai là nhiều developer tưởng reviewer chỉ kiểm tra “app có crash không”. Thực tế, reviewer mở app đúng như người dùng thật: họ bấm thử các nút, đi hết các màn hình chính, thử đăng nhập (bằng tài khoản demo bạn cung cấp), thử mua hàng nếu có in-app purchase, và đối chiếu những gì bạn mô tả trong metadata với trải nghiệm thật.

Điều đó có nghĩa: một nút bấm không làm gì, một màn hình trống chưa kịp làm nội dung, hay một menu còn sót từ bản web đều có thể trở thành lý do bị từ chối — không phải vì reviewer khó tính, mà vì app chưa “hoàn thiện” theo nghĩa trong Guideline 2.1 và 4.2. Cách phòng thủ tốt nhất là tự review app của mình như một reviewer trước khi bấm Submit.

## Guideline 4.2 — Bẫy lớn nhất của PWA sang iOS: wrapper thiếu trải nghiệm native

Guideline 4.2 (Minimum Functionality) nói rõ: app phải có tính năng, nội dung và giao diện nâng nó lên trên mức “đóng gói lại một website”. Nếu app không đặc biệt hữu ích, độc đáo hoặc “ra chất ứng dụng”, Apple sẽ không chấp nhận. Các điểm nhạy cảm hay gặp nhất với team chuyển từ web/PWA sang iOS:

### Dấu hiệu bị đánh giá là web wrapper

- Toàn bộ trải nghiệm là một WebView mở website, kể cả điều hướng, nút Back và các hộp thoại hệ thống.
- Mở app chậm như mở trình duyệt, cuộn trang giật, các thao tác cơ bản (lưu, chia sẻ, quay lại) không có cảm giác native.
- Không tận dụng bất kỳ khả năng nền tảng nào: lưu cục bộ/offline, thông báo, chia sẻ qua share sheet, rung phản hồi, chế độ tối của hệ thống, hay các cử chỉ/điều hướng quen thuộc của iOS.
- App chủ yếu là trang marketing, danh sách link, hoặc nội dung tổng hợp mà không có chức năng riêng đứng được một mình.

### Dải UI trống/thừa và “tàn dư của app mẹ”

Đây là nhóm lỗi rất đời thường nhưng cực kỳ dễ bị bắt:

- **UI trống hoặc thừa:** tab/menu còn đó nhưng bấm vào không có gì, màn hình trống không kèm hướng dẫn hành động tiếp theo, hay các khối giao diện copy nguyên từ web trông “lạc” trên iPhone.
- **Tàn dư của app mẹ không còn tồn tại trên iOS:** nút “Mở trong trình duyệt”, menu footer của website, link tới trang checkout web cho quyền lợi số, banner quảng bá tính năng chỉ có trên web, hay text kiểu “đăng nhập tại shday.app để tiếp tục”.
- **Nút chết và placeholder:** nút bấm không phản hồi, text mẫu chưa thay, ảnh bìa thiếu, hay tính năng được quảng cáo trong mô tả nhưng không tìm thấy trong app.

Mẹo thực tế: hãy rà soát bản iOS bằng một câu hỏi duy nhất cho mỗi màn hình — *“Nếu đây là app đầu tiên người dùng mở, nó có tự giải thích được mình làm gì không, mà không cần sống dựa vào website?”* Nếu câu trả lời là không, đó chưa phải lúc submit.

### Cách tạo giá trị native tối thiểu mà không cần viết lại toàn bộ

Bạn không cần biến PWA thành app native hoàn toàn. Cần là những nâng cấp đủ để reviewer cảm nhận “đây là một app”:

- Điều hướng và tương tác theo chuẩn iOS: tab bar/sheet quen thuộc, chuyển cảnh mượt, trạng thái tải và trạng thái trống có hướng dẫn rõ ràng.
- Lưu dữ liệu cục bộ để app dùng được offline một phần, khởi động nhanh, và không mất dữ liệu khi mạng chập chờn.
- Tích hợp các bề mặt hệ thống đúng chỗ: chia sẻ, thông báo cục bộ, haptic phản hồi nhẹ cho thao tác chính.
- Loại bỏ mọi tàn dư web: menu footer, link mở trình duyệt không cần thiết, và các lối tắt sang trang thanh toán web cho quyền lợi số trong app.

## Guideline 4.8 — Đăng nhập: guest mode trước, Sign in with Apple khi có SSO bên thứ ba

Apple có hai kỳ vọng tách bạch liên quan tới đăng nhập, và cả hai đều ảnh hưởng trực tiếp tới quyết định kiến trúc giai đoạn đầu.

### Ưu tiên chế độ khách cục bộ ở giai đoạn đầu

Theo tinh thần Guideline 5.1.1(v), nếu app không có tính năng bắt buộc dựa trên tài khoản, hãy để người dùng dùng app mà không cần đăng nhập. Đây là chiến lược rất thực tế cho bản iOS đầu tiên của một web/PWA app:

- Người dùng mở app là chơi dùng ngay; tiến độ/lượt chơi/dữ liệu nhẹ lưu cục bộ trên máy.
- Reviewer cũng vào được ngay mà không cần bạn chuẩn bị tài khoản demo phức tạp — giảm rủi ro bị hỏi lại vì không đăng nhập được.
- Khi sản phẩm đã có lý do rõ ràng để cần tài khoản (đồng bộ đa thiết bị, lưu thành tích lâu dài…), lúc đó mới thêm đăng nhập.

Đừng vì “web đã có đăng nhập Google” mà bê nguyên cơ chế đó sang iOS ở bản đầu. Mỗi cơ chế đăng nhập bạn thêm trên iOS đều kéo theo nghĩa vụ tuân thủ ở mục dưới.

### Khi dùng Google SSO trên iOS: bắt buộc kèm Sign in with Apple

Guideline 4.8 (Login Services) quy định: app dùng dịch vụ đăng nhập bên thứ ba hoặc mạng xã hội — ví dụ Google Sign-In, Facebook Login — để thiết lập hoặc xác thực tài khoản chính phải đồng thời cung cấp một lựa chọn đăng nhập tương đương khác, với các đặc tính như giới hạn dữ liệu thu thập, cho phép ẩn email và không thu thập tương tác quảng cáo khi chưa có đồng ý. **Sign in with Apple** là lựa chọn đáp ứng trực tiếp các tiêu chí này.

Nói ngắn gọn cho developer:

- Có nút **Google Sign-In** làm tài khoản chính trên iOS ⇒ phải có **Sign in with Apple** ngang hàng, không được giấu nhỏ hay đặt ở vị trí lép vế.
- Chỉ dùng hệ thống tài khoản tự xây của chính công ty (không qua bên thứ ba) thì yêu cầu này không áp dụng theo đúng chữ guideline — nhưng hãy đọc kỹ các trường hợp ngoại lệ trong tài liệu chính thức của Apple trước khi kết luận.
- Đừng biến việc đăng nhập thành điều kiện để vào app nếu tính năng lõi không phụ thuộc tài khoản; reviewer rất nhạy với “tường đăng nhập” (login wall) không có lý do.

Vấn đề kỹ thuật liên quan từng làm khó không ít team web khi lên production được PINOTE ghi lại trong bài [Google Sign-In từ chối domain production](https://shday.app/blog/google-sign-in-unauthorized-domain-production) — khi chuyển khiếu nại đăng nhập sang các nền tảng mới, hãy kiểm tra lại cấu hình domain/redirect thay vì mặc định “code cũ chạy được là đủ”.

### Có tài khoản thì phải có xóa tài khoản trong app

Một điểm nhạy cảm đi kèm: nếu app hỗ trợ tạo tài khoản, Guideline 5.1.1(v) yêu cầu người dùng phải khởi tạo được việc xóa tài khoản **ngay trong app**. Một trang web hướng dẫn, một địa chỉ email hỗ trợ, hay một form bên ngoài thường không được coi là đủ. Hãy thiết kế luồng xóa tài khoản dễ tìm ngay từ đầu, kèm xác nhận rõ ràng và xử lý dữ liệu liên quan, thay vì chờ bị reject rồi mới vá.

## Guideline 3.1.1 — Thanh toán: Apple In-App Purchase cho quyền lợi số, Polar cho web

Đây là điểm nhạy cảm khiến nhiều team web “đau nhất” khi đưa app lên App Store, vì mô hình kiếm tiền trên web khác hẳn trong app iOS.

Nguyên tắc của Guideline 3.1.1 (In-App Purchase): muốn mở khóa tính năng hoặc chức năng trong app — đăng ký thuê bao, tiền tệ trong game, màn chơi, nội dung cao cấp hay mở khóa toàn bộ ứng dụng — thì phải dùng in-app purchase. App không được tự chế cơ chế mở khóa riêng như license key, mã QR hay ví tiền số cho các quyền lợi này.

### Phân biệt bối cảnh dùng Polar và Apple IAP

| Bối cảnh | Kênh thanh toán phù hợp | Ghi chú thực tế |
|---|---|---|
| Người dùng mua trên website (web/PWA trên trình duyệt) | Polar/checkout web | Đây là sân nhà của Polar: bán gói, cấp quyền lợi qua webhook phía server. |
| Người dùng mở khóa quyền lợi số ngay trong app iOS | Apple In-App Purchase (StoreKit) | Subscription, nội dung cao cấp, mở khóa tính năng trong app đều thuộc nhóm này theo nguyên tắc chung. |
| Hàng hóa/dịch vụ vật lý hoặc dịch vụ ngoài đời thực | Thanh toán ngoài app có thể được phép | Ví dụ giao hàng đồ ăn thật, dịch vụ tại chỗ — không phải quyền lợi số dùng ngay trong app. |

Nói cách khác, Polar và Apple IAP không thay thế nhau theo kiểu “thích dùng cái nào cũng được”: chúng phục vụ hai bề mặt khác nhau. Quyền lợi số được mở trong iOS thì đi qua StoreKit; quyền lợi mua trên web thì xử lý bằng Polar như thường lệ. Phần việc của bạn là ánh xạ hai thế giới này về cùng một khái niệm *entitlement* (quyền lợi), thay vì để logic mua hàng rò rỉ khắp giao diện.

Bạn có thể xem lại quy trình bán hàng quốc tế qua Polar trong bài [Đăng ký Polar.sh từ Việt Nam](https://shday.app/blog/dang-ky-polar-sh-o-viet-nam) để phân định rạch ròi phần web nào giữ nguyên, phần iOS nào phải tách riêng.

### Những điều cần tránh trên bản iOS

- Nút “Mua trên web”, mã QR, hay link điều hướng sang trang checkout Polar để mở khóa quyền lợi số trong app.
- Ngôn ngữ trong app khuyến khích né in-app purchase (ví dụ nhấn mạnh “mua rẻ hơn ở nơi khác”) trên các storefront mà Apple cấm kiểu kêu gọi này.
- Tự mở khóa bằng license key nhập tay hoặc mã quà tặng số cho nội dung phải mua bằng IAP, thay vì dùng credit/gift hợp lệ trong hệ thống của Apple.

Một lưu ý quan trọng để tránh hiểu sai tuyệt đối: Guideline 3.1.1(a) có quy định riêng theo từng khu vực/storefront về entitlement liên kết mua hàng bên ngoài, trong đó thị trường Hoa Kỳ có cách xử lý khác các storefront còn lại. Vì quy định này thay đổi theo khu vực và thời gian, hãy kiểm tra bản Guideline hiện hành trên [Apple Developer](https://developer.apple.com/app-store/review/guidelines/) tại thời điểm submit, và mặc định thiết kế bản iOS theo hướng dùng StoreKit cho quyền lợi số — đây là phương án an toàn và bền nhất cho phần lớn trường hợp.

Ngoài ra, hãy nhớ các nghĩa vụ đi kèm IAP: phải có cơ chế khôi phục giao dịch (restore purchases) cho subscription và các mục có thể khôi phục, mô tả rõ giá và chu kỳ thuê bao, và để reviewer mua thử được ngay trong sandbox.

## Kiến trúc chuẩn bị sớm: lớp adapter mỏng để nối Sign in with Apple và StoreKit/IAP dễ dàng

Cách các team web/PWA tránh “vỡ trận” khi lên iOS là không để logic đăng nhập và thanh toán nằm lẫn trong giao diện hay logic lõi. Thay vào đó, dựng hai lớp adapter mỏng ngay từ đầu:

```typescript
interface AuthService {
  signInAsGuest(): Promise<GuestSession>;
  signInWithApple(): Promise<AccountSession>;   // bản iOS
  signInWithGoogle(): Promise<AccountSession>;  // bản web/Android
  deleteAccount(): Promise<void>;
}

interface PurchaseService {
  getEntitlement(): Promise<Entitlement>;       // quyền lợi hiện tại, không lộ nhà cung cấp
  purchase(planId: string): Promise<void>;
  restorePurchases(): Promise<void>;
}
```

Ý tưởng cốt lõi:

- **Logic lõi chỉ hỏi “quyền lợi hiện tại là gì?”** chứ không biết quyền lợi đến từ Polar, StoreKit hay chế độ khách. Giao diện game/app đứng yên; chỉ thay adapter phía dưới.
- **Web dùng Polar + Google**, **iOS dùng StoreKit + Sign in with Apple** (khi cần), cùng trả về một `Entitlement` chung như `isPro`, `expiresAt`, `source`.
- **Guest mode là adapter mặc định** ở giai đoạn đầu: không tài khoản, không mua trong app, dữ liệu cục bộ — đủ để vượt qua vòng review đầu tiên một cách nhẹ nhàng.
- Khi nối StoreKit thật, bổ sung xác thực giao dịch phía server (App Store Server API/receipt) và bảng ánh xạ SKU ↔ entitlement, thay vì tin hoàn toàn vào callback phía client.

Nhờ vậy, lộ trình chuyển đổi thường đi theo ba bước sạch sẽ: (1) web/PWA chạy guest + Polar như hiện tại; (2) đóng gói iOS với adapter guest và giao diện native tối thiểu; (3) bật Sign in with Apple và StoreKit khi đã có tài khoản/kiếm tiền trong app — mà không phải sửa lại màn hình gốc.

## Checklist trước khi submit: tự review như reviewer

Trước khi bấm Submit, hãy đi qua bảng này trên máy thật (đừng chỉ tin simulator):

| Hạng mục | Câu hỏi tự kiểm tra | Dấu hiệu nguy cơ |
|---|---|---|
| Guideline 4.2 — wrapper | Tắt mạng thử mở app; cuộn và bấm các thao tác lõi có mượt như app native không? | Chỉ là WebView mở web, không có giá trị riêng ngoài trình duyệt |
| UI trống/thừa | Mọi tab/menu/nút có đích đến thật và hữu ích không? | Nút chết, màn hình trống không hướng dẫn, khối giao diện copy từ web |
| Tàn dư web | Có link/nút mở trình duyệt, footer web, hay lối sang checkout web cho quyền lợi số không? | Text “đăng nhập/mua tại website để tiếp tục” trong bản iOS |
| Đăng nhập (4.8) | Chưa đăng nhập có dùng được tính năng lõi không? Nếu có Google thì có Sign in with Apple ngang hàng không? | Login wall vô lý; chỉ có Google; nút Apple bị giấu |
| Xóa tài khoản (5.1.1(v)) | Tạo được tài khoản thì có xóa được ngay trong app không? | Chỉ có email hỗ trợ hoặc link ngoài |
| Thanh toán (3.1.1) | Quyền lợi số trong iOS có mua qua StoreKit, restore được, hiển thị giá/chu kỳ rõ ràng không? | Nút mua Polar/QR/link web cho quyền lợi số trong app |
| Metadata (2.1–2.3) | Mô tả, screenshot có khớp trải nghiệm thật; có tài khoản demo/ghi chú review đầy đủ không? | Quảng cáo tính năng chưa có, thiếu demo account, backend tắt khi review |

## Khi đã bị reject: đọc thư Apple và phản hồi cho đúng cách

Bị reject một lần không phải thảm họa; phản hồi sai cách mới khiến vòng lặp kéo dài. Hãy làm theo thứ tự:

1. **Đọc mã guideline được dẫn** và xác định nguyên nhân gốc (ví dụ 4.2 thường là “thiếu giá trị native”, không phải “sửa màu nút”).
2. **Sửa triệt để trong app**, không tranh luận qua lại với reviewer về cảm nhận chủ quan.
3. **Ghi chú review lần gửi lại thật cụ thể:** tính năng nào đã thêm/sửa, đường dẫn tới màn hình cần kiểm tra, tài khoản demo và sandbox IAP nếu có.
4. **Kiểm tra lại toàn bộ checklist** ở trên trước khi gửi, vì reviewer có thể phát hiện thêm vấn đề mới trong lần duyệt tiếp theo.

## Câu hỏi thường gặp khi đưa app lên App Store

### PWA đóng gói sang iOS có bị cấm tuyệt đối không?

Không. Điều bị từ chối là bản đóng gói thiếu giá trị ứng dụng — tức Guideline 4.2. Một PWA được nâng cấp bằng điều hướng native, lưu cục bộ/offline, bề mặt hệ thống phù hợp và loại bỏ tàn dư web có thể qua được, miễn là trải nghiệm tổng thể tự đứng được như một app.

### Chỉ cho chơi/dùng ở chế độ khách thì có cần Sign in with Apple không?

Nếu chưa có đăng nhập bên thứ ba cho tài khoản chính — và người dùng dùng app không cần tài khoản — thì yêu cầu kèm Sign in with Apple của Guideline 4.8 chưa phát sinh. Khi bạn thêm Google Sign-In làm tài khoản chính trên iOS, lúc đó mới phải bổ sung lựa chọn tương đương.

### Có nút Google Sign-In trên iOS thì có bắt buộc thêm Sign in with Apple?

Theo Guideline 4.8, về nguyên tắc là có: dùng dịch vụ bên thứ ba để thiết lập/xác thực tài khoản chính thì phải cung cấp thêm lựa chọn tương đương, và Sign in with Apple đáp ứng các tiêu chí đó. Hãy đặt hai lựa chọn ngang hàng và dễ thấy như nhau.

### Dùng Polar để bán quyền lợi cho bản iOS có được không?

Quyền lợi số được mở khóa trong app iOS phải dùng Apple In-App Purchase theo Guideline 3.1.1. Polar vẫn là lựa chọn tốt cho bề mặt web/checkout ngoài app; phần iOS nên dùng StoreKit và ánh xạ entitlement về cùng một nguồn sự thật phía server. Lưu ý ngoại lệ theo khu vực ở Guideline 3.1.1(a) — kiểm tra bản hiện hành trước khi dựa vào bất kỳ lối tắt nào.

### Chưa có hệ thống tài khoản thì có cần nút xóa tài khoản không?

Không — nghĩa vụ xóa tài khoản trong app (Guideline 5.1.1(v)) phát sinh khi app hỗ trợ tạo tài khoản. Nếu giai đoạn đầu chỉ chạy guest mode cục bộ, bạn chưa cần luồng này; nhưng hãy thiết kế sẵn adapter để khi thêm tài khoản là thêm được xóa tài khoản cùng lúc.

## Kết luận

Đưa app lên App Store với một sản phẩm web/PWA không khó vì kỹ thuật đóng gói — phần khó là thuyết phục reviewer rằng đây là một ứng dụng thật sự, với đăng nhập đúng luật và kiếm tiền đúng kênh. Ba tư duy giúp bạn đi xa hơn hẳn mặt bằng chung: coi Guideline 4.2 là bài toán trải nghiệm chứ không phải thủ tục, bắt đầu bằng guest mode và chỉ thêm tài khoản/thanh toán khi có lý do rõ ràng, và dựng sẵn lớp adapter `AuthService`/`PurchaseService` để Sign in with Apple cùng StoreKit nối vào được mà không phá vỡ điều đã chạy tốt. Làm ba điều này trước khi submit, và vòng duyệt App Store sẽ nhẹ hơn rất nhiều.

*Bạn đang vận hành một web app/PWA và muốn bán cho người dùng quốc tế? Bắt đầu từ quy trình thanh toán web trong bài [Đăng ký Polar.sh từ Việt Nam](https://shday.app/blog/dang-ky-polar-sh-o-viet-nam), rồi dùng kiến trúc adapter ở trên để mở rộng sang iOS khi sẵn sàng.*
