#[cfg(any(windows, target_os = "macos"))]
const REPOSITORY: &str = match option_env!("GPUI_TODO_UPDATE_REPOSITORY") {
    Some(repo) => repo,
    None => "neko3cs/neko3cs-lab",
};

pub enum Update {
    Current,
    #[cfg(windows)]
    Available(Box<windows::Download>),
    #[cfg(windows)]
    Ready(Box<windows::Pending>),
    #[cfg(target_os = "macos")]
    Available {
        version: String,
        url: String,
    },
}

#[cfg(windows)]
pub use windows::check;

#[cfg(windows)]
mod windows {
    use anyhow::{Context, Result};
    use velopack::{
        UpdateCheck, UpdateInfo, UpdateManager, VelopackAsset,
        sources::{FileSource, GithubSource},
    };

    use super::{REPOSITORY, Update};

    pub struct Download {
        manager: UpdateManager,
        info: Box<UpdateInfo>,
    }

    impl Download {
        pub fn version(&self) -> &str {
            &self.info.TargetFullRelease.Version
        }

        pub fn download(self) -> Result<Update> {
            self.manager.download_updates(&self.info, None)?;
            Ok(Update::Ready(Box::new(Pending {
                manager: self.manager,
                asset: self.info.TargetFullRelease,
            })))
        }
    }

    pub struct Pending {
        manager: UpdateManager,
        asset: VelopackAsset,
    }

    impl Pending {
        pub fn version(&self) -> &str {
            &self.asset.Version
        }

        pub fn restart(&self) -> Result<()> {
            self.manager.apply_updates_and_restart(&self.asset)?;
            Ok(())
        }
    }

    pub fn check() -> Result<Update> {
        let manager = if let Some(path) = std::env::var_os("GPUI_TODO_LOCAL_FEED") {
            UpdateManager::new(FileSource::new(path), None, None)
        } else {
            let source =
                GithubSource::new(&format!("https://github.com/{REPOSITORY}"), None, false);
            UpdateManager::new(source, None, None)
        }
        .context("更新機能は Velopack でインストールしたアプリから利用できます")?;

        if let Some(asset) = manager.get_update_pending_restart() {
            return Ok(Update::Ready(Box::new(Pending { manager, asset })));
        }

        match manager.check_for_updates()? {
            UpdateCheck::UpdateAvailable(info) => {
                Ok(Update::Available(Box::new(Download { manager, info })))
            }
            UpdateCheck::NoUpdateAvailable => Ok(Update::Current),
            UpdateCheck::RemoteIsEmpty => anyhow::bail!("公開済みの Windows 更新情報がありません"),
        }
    }
}

#[cfg(target_os = "macos")]
pub fn check() -> anyhow::Result<Update> {
    use std::time::Duration;

    use semver::Version;
    use serde::Deserialize;

    #[derive(Deserialize)]
    struct Release {
        tag_name: String,
        draft: bool,
        prerelease: bool,
        assets: Vec<Asset>,
    }

    #[derive(Deserialize)]
    struct Asset {
        name: String,
        browser_download_url: String,
    }

    let current = Version::parse(env!("CARGO_PKG_VERSION"))?;
    let arch = std::env::consts::ARCH;
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(15)))
        .build()
        .into();
    let endpoint = format!("https://api.github.com/repos/{REPOSITORY}/releases?per_page=100");
    let releases: Vec<Release> = agent
        .get(endpoint)
        .header("Accept", "application/vnd.github+json")
        .header("User-Agent", "gpui-todo")
        .call()?
        .body_mut()
        .read_json()?;

    let latest = releases
        .into_iter()
        .filter(|release| !release.draft && !release.prerelease)
        .filter_map(|release| {
            let version = Version::parse(release.tag_name.strip_prefix("release-")?).ok()?;
            let filename = format!("gpui-todo-{version}-macos-{arch}.dmg");
            let asset = release
                .assets
                .into_iter()
                .find(|asset| asset.name == filename)?;
            Some((version, asset.browser_download_url))
        })
        .max_by(|(left, _), (right, _)| left.cmp(right));
    let (version, url) =
        latest.ok_or_else(|| anyhow::anyhow!("公開済みの macOS 配布物がありません"))?;
    Ok(if version > current {
        Update::Available {
            version: version.to_string(),
            url,
        }
    } else {
        Update::Current
    })
}

#[cfg(not(any(windows, target_os = "macos")))]
pub fn check() -> anyhow::Result<Update> {
    anyhow::bail!("更新機能は Windows と macOS で利用できます")
}
