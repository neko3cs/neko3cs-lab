#Requires -Version 7.0
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $true

Push-Location (Join-Path $PSScriptRoot '..')
try {
    $packages = (cargo metadata --locked --no-deps --format-version 1 | ConvertFrom-Json).packages
    $version = ($packages | Where-Object Name -eq 'gpui-todo').version
    cargo build --release --locked --target x86_64-pc-windows-msvc --target-dir target

    $dist = (New-Item -ItemType Directory -Force dist).FullName
    $scratch = (New-Item -ItemType Directory (Join-Path $dist ([guid]::NewGuid().ToString()))).FullName
    try {
        $stage = (New-Item -ItemType Directory (Join-Path $scratch 'app')).FullName
        $assets = Join-Path $scratch 'releases'
        Copy-Item target/x86_64-pc-windows-msvc/release/gpui-todo.exe $stage
        dotnet tool run vpk -- pack --packId Neko3cs.GpuiTodo --packTitle 'GPUI ToDo' `
            --packVersion $version --packDir $stage --mainExe gpui-todo.exe `
            --runtime win-x64 --channel gpui-todo-win-x64 --outputDir $assets
        $output = (New-Item -ItemType Directory -Force (Join-Path $dist "windows-$version")).FullName
        foreach ($asset in Get-ChildItem -LiteralPath $assets -File) {
            Copy-Item -LiteralPath $asset.FullName -Destination $output -Force
        }
    } finally {
        $resolved = (Resolve-Path -LiteralPath $scratch).Path
        if ((Split-Path -Parent $resolved) -eq $dist) {
            Remove-Item -LiteralPath $resolved -Recurse
        }
    }
} finally {
    Pop-Location
}
