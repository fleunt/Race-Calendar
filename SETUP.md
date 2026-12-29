# Setting up the live race calendar

Everything here is free, and no card is needed. Parts 1 and 2 are the same steps as Movie Roulette, plus Google sign-in for admin.

## Part 1: Firebase (the shared data)

1. Open https://console.firebase.google.com and create a **new project** called Race Calendar. Leave Google Analytics off. Stay on the free Spark plan.
2. **Create the database.** Go to Databases & Storage > Firestore > Create database. Choose Standard edition if it asks, location **australia-southeast2 (Melbourne)**, and **production mode**.
3. **Paste the rules.** In Firestore, open the Rules tab. Replace everything there with the contents of `firestore.rules`, then press Publish.
4. **Turn on Google sign-in.** Go to Security > Authentication > Sign-in method, choose Google, turn it on and press Save. Leave the other sign-in methods off.
5. **Allow the web address.** In Authentication, open Settings > Authorized domains and add `fleunt.github.io`.
6. **Get the config (already done).** Go to Project settings (the cog) > General > Your apps. Add a web app called Race Calendar, without Firebase Hosting. Firebase shows a block of values that starts with `apiKey`.
7. The values are already filled in in `config.js`. They aren't secret.

## Part 2: GitHub (the web page)

1. Create a **public** repository called `Race-Calendar`.
2. Choose Add file > Upload files, and add the four files from `upload-to-github`: `index.html`, `races.js`, `config.js` and `firestore.rules`.
3. Go to Settings > Pages > Deploy from a branch, choose `main` and `/ (root)`, and press Save.
4. After a minute or two the site is at https://fleunt.github.io/Race-Calendar/

GitHub may email you about a "secret" in `config.js`. As with Movie Roulette, that's expected. Close it as "Won't fix" and don't rotate the key.

## Part 3: Make yourself admin and set the password

1. Open the site, press **Admin**, then **Sign in with Google**. It says you aren't an admin yet and shows your **admin code**.
2. In Firebase, open Firestore > Data and press Start collection. The collection ID is `admins`. For the document ID, paste your admin code. Add one field called `ok`, type boolean, value true. Press Save.
3. Back on the site, press **Sign in with Google** again. You're asked to set the cult password. A few random words is best.
4. Share the link and the password with the cult. Each person adds their own name.

If someone forgets the password, or you do, sign in as admin and set a new one. Nobody loses their picks.

## Part 4: The weekly email and backup

1. Open https://script.google.com with the Google account that should get the email, and create a new project called Race calendar email.
2. Delete what's there and paste in all of `weekly-email.gs`.
3. In Project Settings (the cog), check that the time zone is Melbourne or Sydney.
4. At the top of the script, fill in `CODE`. To get it, go to Admin on the site and press **Copy the weekly email code**.
5. Choose `sendNow` beside the Run button and press **Run**. Google asks for permission the first time. It warns that the app isn't verified, because you made it yourself: choose Advanced, then continue.
6. Check your inbox for the email and its backup file.
7. Choose `turnOn` and press **Run** once. The email then arrives every Monday between 7 and 8 am.

Don't put the filled-in script on GitHub: the code in it opens the calendar, just as the password does. If you change the cult password, copy the new code into the script.

## Optional: restrict the key

In Google Cloud Console > APIs & Services > Credentials > Browser key, you can allow only certain websites, as you did for Movie Roulette. This time add **both** addresses, or Google sign-in stops working:

- `https://fleunt.github.io/*`
- `https://race-calendar-f8ead.firebaseapp.com/*`

## Later changes

- **New version of the site:** replace `index.html`. Nobody's picks are touched.
- **New race list:** replace `races.js`.
- **`config.js`** never needs to change again.
