# Putting Auxi online

This uses free plans, without a bank card as far as their pages say. Plans change, so look at
the prices before you sign up. You need about half an hour and a copy of this repository on
your own GitHub account.

What it means that everything is free:

- **Render** runs the server. It sleeps after 15 minutes without visitors, and then the first
  page takes about a minute. Its files are lost at every restart, so pictures go elsewhere.
- **MongoDB Atlas** keeps the data, up to 512 MB. It pauses a database that nobody has used
  for 30 days. You can start it again on its website.
- **Cloudinary** keeps the pictures.

Keep every password and secret from these steps in a password manager. Never put them into
the code or a commit.

## 1. The database, at MongoDB Atlas

1. Sign up at <https://www.mongodb.com/atlas> and create a **free** cluster.
2. Under **Database Access**, add a user with a long generated password.
3. Under **Network Access**, allow access from anywhere (`0.0.0.0/0`). Render's free plan has
   no fixed address of its own. The user's password is what protects the data, so make it long.
4. Press **Connect**, then **Drivers**, and copy the address. Put the password into it, and the
   name `auxi` before the question mark:
   `mongodb+srv://USER:PASSWORD@cluster.example.mongodb.net/auxi?retryWrites=true`

That address is `MONGO_URL`.

## 2. The pictures, at Cloudinary

1. Sign up at <https://cloudinary.com>.
2. Find your **API keys** in the settings, and copy the address that looks like
   `cloudinary://key:secret@name`.

That address is `CLOUDINARY_URL`. Without it Auxi still works, but pictures get lost.

## 3. The server, at Render

1. Sign up at <https://render.com> with your GitHub account.
2. Press **New**, then **Blueprint**, and choose your copy of this repository. Render reads
   [`render.yaml`](../render.yaml).
3. Fill in `MONGO_URL` and `CLOUDINARY_URL`. Leave the two Google values empty for now.
   `SESSION_SECRET` is made for you.
4. Wait for the build, then open the address Render shows, such as
   `https://auxi-abcd.onrender.com`. Press **Try the demo**.

5. Check that the limits on attempts tell visitors apart: open `/api/health` at your address.
   `yourAddress` has to be the one that a page such as <https://www.whatismyip.com> shows for
   you. If it is another one, add `PROXY_COUNT` with the value 2 under **Environment**, and
   go up until it is right. Never go further, because then visitors could make one up.

With an address of your own, also add `APP_ORIGIN` with that address, such as
`https://auxi.example`. Otherwise Auxi uses the one from Render.

## 4. Google sign-in, if you want it

1. Open <https://console.cloud.google.com> and create a project.
2. Set up the **consent screen**: for external users, with the name Auxi and your email. It
   needs no special permissions, only `openid`, `email` and `profile`. Publish it, because
   while it is in testing only people on a list can log in.
3. Under **Credentials**, create an **OAuth client ID** for a **web application**. Add this
   authorized redirect address, with your own address in front:
   `https://auxi-abcd.onrender.com/api/google/callback`
4. In Render, open **Environment** and fill in `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
   Render starts the server again, and the login page shows **Continue with Google**.

To try it on your own computer, add `http://localhost:5173/api/google/callback` as well, and
put both values into `.env`.

## If something does not work

| What you see | What to look at |
| --- | --- |
| The build fails | The log in Render. It says which command failed |
| The server stops right after starting | The log names the setting that is missing or wrong |
| It cannot reach the database | Network Access in Atlas, and the password in `MONGO_URL`. Signs such as `@` in a password have to be written as `%40` |
| "This request came from another site" | `APP_ORIGIN` has to be exactly the address in the browser |
| Google says `redirect_uri_mismatch` | The redirect address at Google has to match, letter by letter |
