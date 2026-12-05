# DOS Wasm X

> 🏆 **World's first** browser-based DOS emulator with **native-speed, lag-free [Roland MT-32 MIDI emulation](#roland-mt-32-support)** — no plugins, no compromise.

![screenshot](screenshots/screenshot-mt32lcd-gameplay.png)

This is a browser based DOS emulator designed around ease of use and stability. It is based on the newer DosBox-X codebase and thus supports both Windows 95 and Windows 98 installations. However if you just want to use DOS applications and games you can stay in DOS mode. To begin using it simply drag and drop any application or game files onto the emulator. You can then save your hard disk with the click of a button or just exit if you want to discard your changes. I went with a simple and clean interface to try and make it approachable and non-intimidating. The hard disk saves directly in your browser so you can come back later and continue where you left off. It's like your own personal virtual machine on the web!

Supports the following features -
- Fully web based application - using web assembly
- Roland MT-32 MIDI Audio Emulation (using Munt/mt32emu) with real-time LCD message display
- **MT-32 Game Catalog** — browse 512 MT-32-compatible DOS games with descriptions, featured picks, one-click local/online import, EN/中文 UI, and light/dark themes ([details](#mt-32-game-catalog))
- Save hard drive to the browser (512mb, 1 gig, or 2 gig options)
- Automatic support for a variety of file formats (Iso, Zip, Bin, Cue, Img, 7z)
- Customize RAM (32mb, 64mb, 128mb)
- Import/export files into and out of the emulator
- Export your entire hard disk image for local saving
- Load/change CD while emulator is running
- Floppy Disk Support
- Speed up/slow down emulator time
- Mobile mode
- On scren keyboard
- Gamepad support
- Customize Mouse Sensitivity
- Dark Mode
- Audio support
- Full screen
- Zoom controls
- Mouse capture
- Resize resolution
- Customize CPU speed
- Host the application yourself
- Customize startup hard drive image
- Send CTRL/ALT/DELETE
- Pause/Unpause
- Import existing IMG hard disk if you already have one

You can try it here: https://www.neilb.net/doswasmx/   (PS: No MT-32 supported!)

Try my repo here: https://anomixer.github.io/DosWasmX/ (PS: Full MT-32 supported!)

# Hosting
You can host the app on your own web server. Copy everything in the `dist\` folder to your web server. Alternatively, you can use the pre-configured **GitHub Actions workflow** to automatically deploy the `dist/` folder to GitHub Pages when pushing to the `master` branch (ensure your Repository's Pages source is configured to "GitHub Actions" in Settings).

Also you can optionally configure a Default Hard Drive to load when users navigate to your application. After Saving/Configuring a Hard Drive locally you can export it from the advanced menu.

![exportdrive](screenshots/exportdrive.PNG)

Then update the settings.js file with the path to your img file

```javascript

var DOSWASMSETTINGS = {
    CLOUDSAVEURL: "",
    ISOURL: "",
    DEFAULTIMG: "https://www.yourwebsite.com/hdd.img"
}

```

# Startup Script
You can automate a startup script by creating a "DOSWASMX.BAT" file. It needs to live in the root C:\\ drive, not in any subfolder. At the root type "EDIT DOSWASMX.BAT" to create the file and put each command on a seperate line. Then save your file and the hard drive. Example -

![doswasmx.bat](docs/doswasmxbat.png)


# Build Instructions
You will need a Linux environment to build DOS Wasm X

- create a folder outside of this repo to install emscripten
- git clone https://github.com/emscripten-core/emsdk.git
- cd emsdk
- ./emsdk install 3.1.49
- ./emsdk activate 3.1.49
- source ./emsdk_env.sh
- replace Binaryen with special version
  - replace the file wasm-opt in `emsdk/upstream/bin/wasm-opt` with the one from this repo `code/wasm-opt`
  - navigate to the `emsdk/upstream/bin/` folder and run `chmod +x wasm-opt`
  - this is needed because default Binaryen does not support Exceptions and Asyncify together
  - huge credit goes to @Caiiiycuk for developing this! 
  - see references below if you prefer to get wasm-opt directly from his releases page
- navigate back to the code folder in the DosWasmX repo
- run `make`
  - you will get a build error towards the end saying EM_CACHE_IS_LOCKED
  - to get past this error simply copy the faulting emcc command from the terminal and run it manually (See screenshot below)
  - this should succeed and then run `make` again to finish building
  - later builds should not get this error after you do this one time fix
- this process will update the main.js and main.wasm files in your dist folder
- now serve the dist folder from a webserver and Enjoy!

The emscripten installation above is a one time setup however you will need to always run `source ./emsdk_env.sh` from the emscripten folder every time you close the terminal and before running `make`. This is because the emscripten compiler does not get saved to the PATH

![builderror](screenshots/builderror2.PNG)

# Docker

If you wish to run directly in a container, you can use the following command after installing Docker Desktop:

```bash
docker run -d -p 80:80 nbarkhina/doswasmx
```

Once it has started, you can open your browser to [http://localhost](http://localhost).

# Online Documentation

For more extensive guides and technical information please refer to our [Online Documentation](https://nbarkhina.github.io/DosWasmX/)

# Screenshots

![screenshot](screenshots/screenshot2.png)


![screenshot](screenshots/screenshot3.png)


![screenshot](screenshots/screenshot4.png)


![screenshot](screenshots/screenshot5.png)


![screenshot](screenshots/screenshot6.png)


![screenshot](screenshots/screenshot7.png)


![screenshot](screenshots/screenshot8.png)

# Mobile Mode

![screenshot](screenshots/mobile.PNG)

# Overlay

- There is also a built in Overlay menu which can be accessed by pressing the tilde key on the keyboard "~"
- This can be useful for getting at certain functions when using a Gamepad Controller or to access the onscreen keyboard

![screenshot](screenshots/overlay.PNG)

![screenshot](screenshots/onscreenkeyboard.PNG)

# Installing Windows
DOS Wasm X supports installing Windows 95 or Windows 98 using your own copy of Windows. Simply drag and drop the ISO onto the startup page. DOS Wasm X will detect the Windows CD and begin the installation process. If you choose to Install Windows 95 you may get the error below. Simply click OK and then cancel when it asks you for the Path to the CD. This will allow you to continue with the installation. The reason for this error is because at this stage of the process the CD drivers have not yet been loaded. However after restarting Windows it will detect the CD Drive and finish installing the drivers successfuly. Always remember to shut down windows in the guest OS before exiting the page. This will automatically save your hard drive changes to the browser and prevent scandisk from running the next time you boot into Windows.

![screenshot](screenshots/win95error.PNG)

# Roland MT-32 Support
DOS Wasm X supports Roland MT-32 emulation out of the box using Munt (mt32emu).

To enable MT-32 audio in games:
1. Make sure your games are configured to use **Roland MT-32** or **LAPC-I** for music (usually configured via the game's `SETUP.EXE` or `INSTALL.EXE`).
2. The emulator will automatically attempt to fetch `MT32_CONTROL.ROM` and `MT32_PCM.ROM` from your web server's root. Make sure to place these two ROM files in your `dist/` directory on your server. (Note: If you are deploying via the provided GitHub Actions workflow, these ROM files will be downloaded automatically during the deployment process, so you do not need to add them to your git repository.)
3. **Local Development**: When running locally with `run.bat`, the script will automatically detect if the ROM files are missing and download them from [archive.org](https://archive.org/download/mame-versioned-roland-mt-32-and-cm-32l-rom-files/MT-32_v1.07_legacy_ROM_files.zip).
4. **MT-32 LCD Display**: When a game sends MT-32 LCD messages (e.g., song titles or patch names), they are displayed in real-time next to the page header as `MT-32 LCD Messages: xxxxxxxxx`.
5. **Performance Recommendation**: For the best audio quality and emulation speed, run the emulator in a **dedicated, independent browser tab**. Avoid running multiple active tabs with heavy tasks or playing audio simultaneously, to prevent resource competition that can cause audio stuttering.

# MT-32 Game Catalog

Click the **MT-32 Games** button on the start page to browse a catalog of **512 MT-32-compatible DOS games** (511 native MT-32 titles from the [VOGONS Wiki list](https://www.vogonswiki.com/index.php/List_of_MT-32-compatible_computer_games) plus Privateer, which uses General MIDI tracks routed through MT-32).

Features:
- Search, category filters (native / GM→MT-32 / New / Old / CM-Series / Intelligent Mode), sorting, and 33 featured picks with player-focused descriptions.
- **Local file import**: pick a game, then choose your own ISO / ZIP / BIN+CUE to load it into the emulator. You must supply your own legally obtained game files — no game images are distributed here.
- **Online source import**: **137 titles** can be imported directly from the external ZIP library of [chinese-dos-games-web](https://github.com/anomixer/chinese-dos-games) via a CORS-enabled Cloudflare proxy (~800 MB in total, ~5.8 MB per title). Please respect the original authors.
  - Every entry was verified twice: the remote ZIP's central directory was parsed (HTTP range requests, no full download) to confirm the declared executable really exists, then each title was actually launched in a headless-but-real browser and its canvas inspected, so the button only appears for games that really boot to a playable screen.
  - Coverage includes Ultima VI, both *Worlds of Ultima* spin-offs and both Underworlds, Might & Magic IV/V plus Swords of Xeen, the Sierra adventure line (King's Quest, Space Quest, Police Quest, Leisure Suit Larry), all four Carmen Sandiego titles, the Sim line (SimCity 2000, SimAnt, Civilization, Colonization, Railroad Tycoon), Wing Commander I/II, Dune II, Mortal Kombat I/II, X-COM, Master of Orion, Darklands, Betrayal at Krondor, The Legend of Kyrandia and many more.
  - Twelve titles were **deliberately excluded** after testing because they cannot boot without media or memory the emulator does not provide: they demand a CD-ROM (Crusade, Star Wars: X-Wing, Death Gate, The Hunt for Red October), an EMS/XMS configuration (Ultima VII 1 & 2, Jagged Alliance: Deadly Games), hang on a black screen (Might & Magic III, Wrath of the Demon), or crash on missing files / run an installer (Warlords II Deluxe, Z, Wing Commander Academy). Their cards simply keep the local-import button.
- **MT-32 setup notes**: titles with documented notes show a compatibility hint — *ready to play* (green), *needs setup* (amber, e.g. a specific version or fanmade patch), or *limited support* (red, known distortion on New/Old MT-32). Two titles (Monkey Island 2, Indy Atlantis) get their documented `r` launch flag added automatically; the rest are not silently reconfigured, since their issues are version/patch related rather than a wrong sound setting. Titles without a documented note show no colour bar rather than a guessed one.
- EN / 中文 UI switch (top right) follows your browser language on first visit and remembers your choice.
- Light / dark theme toggle that applies to both the main UI and the catalog.
- GOG / Steam search links on each card for store descriptions and screenshots. MT-32 ROMs are **not** included; see the ROM setup instructions above.

# Common DOS Commands

- DIR - Display list of files and directories
- CD - Change the current directory
- XCOPY - Copy Files
- DEL - Delete one or more files
- MKDIR - Create a directory

You can also type HELP at the command line to get a list of commands.

# References
The Following codebases were used in some part in creating this app

- DOSBox-X (Core Engine)
  - https://github.com/joncampbell123/dosbox-x 
- DOSBox Pure (Onscreen Keyboard)
  - https://github.com/schellingb/dosbox-pure
- JS Dos (JSDos Asyncify Module)
  - https://github.com/caiiiycuk/js-dos 
- Binaryen with Exceptions and Asyncify 
  - https://github.com/caiiiycuk/binaryen-fwasm-exceptions
- Emscripten 
  - https://github.com/emscripten-core/emscripten

# AI Agents Development Log
The integration and optimization of Roland MT-32 emulation were fully completed with the assistance of AI Agents. A detailed log of the development process — including compilation error fixes, performance optimizations, the MT-32 LCD display feature, and critical bug fixes such as the `cwrap` function signature mismatch — can be found in [AGENTS.md](AGENTS.md).

# Disclaimer
This app was made for fun and is not affiliated or associated with Microsoft.
