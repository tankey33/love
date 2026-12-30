ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0 CHECK(must_change_password IN(0,1));
ALTER TABLE users ADD COLUMN verification_method TEXT NOT NULL DEFAULT 'email' CHECK(verification_method IN('email','admin'));
