- upload file vaf tai file
- tai anh
- dang nhap va phan quyen
- quan ly lich su thay doi trang thai
- Ghi chu





- Dau tien copy source qua chay local => test web oke (.env, port)
- D:\xampp\apache\conf\extra\httpd-vhosts.conf => sua 

# Cấu hình cho task.tdu.edu.vn (HTTP)
<VirtualHost *:80>
    ServerName task.tdu.edu.vn
    ServerAlias www.task.tdu.edu.vn
    Redirect permanent / https://task.tdu.edu.vn/
</VirtualHost>

# Cấu hình cho task.tdu.edu.vn (HTTPS)
<VirtualHost *:443>
    ServerAdmin webmaster@task.tdu.edu.vn
    DocumentRoot "D:/xampp/htdocs/quanlyyeucau_pm"
    ServerName task.tdu.edu.vn
    ServerAlias www.task.tdu.edu.vn
    ErrorLog "logs/quiz-error.log"
    CustomLog "logs/quiz-access.log" combined

    SSLEngine on
    SSLCertificateFile "D:/xampp/apache/conf/ssl/star_tdu_edu_vn_cert.pem"
    SSLCertificateKeyFile "D:/xampp/apache/conf/ssl/__tdu_edu_vn.key"
    SSLCertificateChainFile "D:/xampp/apache/conf/ssl/Chain_RootCA_Bundle.crt"

    <Directory "D:/xampp/htdocs/tdu-quiz">
        AllowOverride All
        Require all granted
    </Directory>

    # Reverse Proxy cho Next.js
    ProxyPass "/" "http://10.0.0.3:4000/"
    ProxyPassReverse "/" "http://10.0.0.3:4000/"
</VirtualHost>


- restart xampp
- vao C:\Windows\System32\drivers\etc\hosts : them duong domain vao (vd:task.tdu.edu.vn)

- vao matbao
https://login.matbao.net/Users/Login?ReturnUrl=%2f
quan tri ten mien => Bản ghi DNS => add

Tạo bản ghi: Nhập giá trị theo các thông tin bên dưới để tạo bản ghi. Xem hướng dẫn chi tiết.
Host: tien to (task trong task.tdu.edu.vn)
loai: A (Address)
Giá trị: 115.75.96.176
TTL: mac dinh 


