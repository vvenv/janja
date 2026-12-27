use zed_extension_api as zed;

struct JanjaExtension;

impl zed::Extension for JanjaExtension {
    fn new() -> Self {
        Self
    }

    fn language_server_command(
        &mut self,
        id: &zed::LanguageServerId,
        worktree: &zed::Worktree,
    ) -> Result<zed::Command, String> {
        if id.as_ref() != "janja-language-server" {
            return Err(format!("Unknown language server: {id}"));
        }

        let env = worktree.shell_env();

        if let Some(server) = worktree.which("janja-language-server") {
            return Ok(zed::Command {
                command: server,
                args: vec!["--stdio".to_string()],
                env,
            });
        }

        // `dist/` is gitignored, so only use this checkout when the built CLI
        // is present. Otherwise fall back to the published npm package.
        let local_cli = "packages/janja-language-server/dist/cli.js";
        if worktree.read_text_file(local_cli).is_ok() {
            let node = worktree.which("node").unwrap_or_else(|| "node".to_string());
            let cli = format!("{}/{local_cli}", worktree.root_path());
            return Ok(zed::Command {
                command: node,
                args: vec![cli, "--stdio".to_string()],
                env,
            });
        }

        if let Some(npx) = worktree.which("npx") {
            return Ok(zed::Command {
                command: npx,
                args: vec![
                    "--yes".to_string(),
                    "janja-language-server".to_string(),
                    "--stdio".to_string(),
                ],
                env,
            });
        }

        Err("janja-language-server not found".to_string())
    }
}

zed::register_extension!(JanjaExtension);
