# RideLog setup (Google Apps Script version)

1. Open your Google Sheet > Extensions > Apps Script. Delete the sample code, paste apps_script.gs,
   and change SECRET to your own long random text. Save.
2. Deploy > New deployment > gear icon > Web app. Execute as: Me. Who has access: Anyone. Deploy.
   Authorize when asked (Advanced > Go to project). Copy the Web app URL.
3. Push this folder to GitHub. Render: New > Web Service, build: pip install -r requirements.txt,
   start: gunicorn app:app. Environment variables:
   - APP_PIN = your login PIN
   - SCRIPT_URL = the Web app URL
   - SCRIPT_SECRET = the same text you put in SECRET
4. Deploy and open the Render URL.

Local test (PowerShell): pip install -r requirements.txt, then set the 3 variables with $env:NAME="value",
run python app.py, open http://127.0.0.1:5000
After changing the Apps Script code later: Deploy > Manage deployments > edit > New version.
"# test" 
