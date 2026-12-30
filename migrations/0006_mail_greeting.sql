UPDATE settings SET mail_body='{{recipient}}，你好！
'||mail_body WHERE mail_body NOT LIKE '%{{recipient}}%';
