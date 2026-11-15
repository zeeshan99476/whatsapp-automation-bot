# Force push rewritten history to ALL 3 repositories on all 15 accounts
$ErrorActionPreference = "Continue"

$accountsFile = Join-Path $env:USERPROFILE ".gh_accounts.json"
$accounts = Get-Content $accountsFile | ConvertFrom-Json

$repos = @("twitter-reply-guy", "instagram-scraper", "whatsapp-automation-bot")
$branch = "main"

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "Force Pushing to ALL 3 Repositories" -ForegroundColor Cyan
Write-Host "========================================`n" -ForegroundColor Cyan

$totalSuccess = 0
$totalFailed = 0

foreach ($repo in $repos) {
    Write-Host "`n--- Repository: $repo ---`n" -ForegroundColor Yellow
    
    $repoSuccess = 0
    $repoFailed = 0
    
    foreach ($account in $accounts.PSObject.Properties) {
        $alias = $account.Name
        $username = $account.Value.username
        $token = $account.Value.token
        
        $url = "https://$($username):$($token)@github.com/$($username)/$repo.git"
        
        Write-Host "[$alias] Pushing to $repo ..." -NoNewline
        
        try {
            $output = git push -f $url $branch 2>&1
            
            if ($LASTEXITCODE -eq 0) {
                Write-Host " OK" -ForegroundColor Green
                $repoSuccess++
                $totalSuccess++
            } else {
                Write-Host " FAILED" -ForegroundColor Red
                $repoFailed++
                $totalFailed++
            }
        } catch {
            Write-Host " FAILED" -ForegroundColor Red
            $repoFailed++
            $totalFailed++
        }
    }
    
    Write-Host "`n$repo Summary: Success=$repoSuccess, Failed=$repoFailed" -ForegroundColor $(if ($repoFailed -eq 0) { "Green" } else { "Yellow" })
}

Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "FINAL SUMMARY" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Total Pushes: $($totalSuccess + $totalFailed)" -ForegroundColor White
Write-Host "Success: $totalSuccess" -ForegroundColor Green
Write-Host "Failed: $totalFailed" -ForegroundColor $(if ($totalFailed -eq 0) { "Green" } else { "Red" })
Write-Host "========================================`n" -ForegroundColor Cyan

if ($totalSuccess -gt 0) {
    Write-Host "Git history rewritten on $totalSuccess repositories!" -ForegroundColor Green
    Write-Host "Your main account (zhnr01) is being removed from contributors" -ForegroundColor Green
    Write-Host "All commits now show as zeeshan99476" -ForegroundColor Green
    Write-Host "`nNote: GitHub may take a few minutes to update the contributors list" -ForegroundColor Yellow
}
