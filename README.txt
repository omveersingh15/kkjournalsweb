KK JOURNALS — UPDATED WEBSITE

For local viewing and enquiry saving, start the local Node.js server described below. Uploading only these static pages to hosting will not save enquiries.

Content expanded using the public KK Journals website reviewed 25 November 2026: thesis support, publication assistance, admission guidance, research training, software, printing and skill books. Contact email, telephone and WhatsApp are configured. The local Node.js server saves Contact and Admission enquiries to data/enquiries.csv.

The source uploads did not include assets. Replacement responsive CSS, JavaScript and the official website logo are included. The official logo is assets/kklogo.jpg, retrieved from the public KK Journals website.

Privacy and terms pages remain drafts for business review. Confirm service scope and contact details before publication. No payment collection is configured.

Added admission-process.html and contact.html, based on the public admission pages. The admission enquiry form saves to the same local CSV register when used through the local server.

Added journey.html: one-page visual history from 2014 to 2026, with original gallery photos, era sections, category filters and keyboard-accessible photo viewer. Open journey.html directly or choose Since 2014 in navigation. Photographs are bundled for offline viewing.

LOCAL ENQUIRY SERVER

This folder now includes a small local Node.js server. It serves the website and saves Contact and Admission enquiries in data/enquiries.csv on this computer.

To start it on Windows:
1. Open PowerShell in this folder (the folder containing server.js).
2. Run: node server.js
3. Open: http://127.0.0.1:3000
4. Keep the server window open while using the site. Press Ctrl+C in that window to stop it.

Do not open index.html directly or use VS Code Live Server for form submissions. Use the address above so the forms can reach the saving service. The server listens only on this computer (127.0.0.1). This is for local/demo use; it is not reachable by public website visitors. For public use, deploy a protected backend.

Saved enquiries are in data/enquiries.csv and can be opened in Excel. Keep that file private. To remove the saved enquiries, stop the server and delete data/enquiries.csv. To remove the local saving feature, stop the server and remove server.js; restore the previous email-draft handling in assets/script.js and the Contact and Admission form wording in contact.html and contact.html.

EMAIL DELIVERY

Contact and admission enquiries are emailed to kkjournals2014@gmail.com using the Resend API, and are also saved locally in data/enquiries.csv. Configure RESEND_API_KEY and ENQUIRY_FROM_EMAIL as environment variables on the server. ENQUIRY_FROM_EMAIL must be a sender address verified with your Resend account. Keep the API key private and out of website files. If email settings are missing or delivery fails, the enquiry is still saved locally and the form reports that email delivery did not complete.
