// Play N Control 설치 파일.
// 두 번 누르면 관리자 권한을 받고, 안에 든 키트를 임시 폴더에 풀어 QuickInstall.ps1 을 실행한다.
// 인터넷에서 따로 받아 오는 것은 없다. 등록 요청과 승인 대기는 QuickInstall.ps1 이 한다.
package main

import (
	"archive/zip"
	"bufio"
	"bytes"
	_ "embed"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"unicode/utf16"
	"unsafe"
)

//go:embed kit.zip
var kit []byte

var version = "dev"

var (
	shell32  = syscall.NewLazyDLL("shell32.dll")
	kernel32 = syscall.NewLazyDLL("kernel32.dll")
)

// 콘솔 글자표와 상관없이 한글이 깨지지 않게 쓴다
func say(s string) {
	s += "\r\n"
	h, err := syscall.GetStdHandle(syscall.STD_OUTPUT_HANDLE)
	var mode uint32
	if err != nil || syscall.GetConsoleMode(h, &mode) != nil {
		fmt.Print(s)
		return
	}
	u := utf16.Encode([]rune(s))
	var n uint32
	kernel32.NewProc("WriteConsoleW").Call(uintptr(h), uintptr(unsafe.Pointer(&u[0])), uintptr(len(u)), uintptr(unsafe.Pointer(&n)), 0)
}

func isAdmin() bool {
	r, _, _ := shell32.NewProc("IsUserAnAdmin").Call()
	return r != 0
}

// 같은 파일을 관리자 권한으로 다시 연다 (윈도우 확인 창이 뜬다)
func elevate() bool {
	exe, err := os.Executable()
	if err != nil {
		return false
	}
	verb, _ := syscall.UTF16PtrFromString("runas")
	file, _ := syscall.UTF16PtrFromString(exe)
	r, _, _ := shell32.NewProc("ShellExecuteW").Call(0, uintptr(unsafe.Pointer(verb)), uintptr(unsafe.Pointer(file)), 0, 0, 1)
	return r > 32
}

func unpack(dst string) error {
	zr, err := zip.NewReader(bytes.NewReader(kit), int64(len(kit)))
	if err != nil {
		return err
	}
	for _, f := range zr.File {
		p := filepath.Join(dst, filepath.FromSlash(f.Name))
		if !strings.HasPrefix(p, filepath.Clean(dst)+string(os.PathSeparator)) {
			return fmt.Errorf("bad path in kit: %s", f.Name)
		}
		if f.FileInfo().IsDir() {
			if err := os.MkdirAll(p, 0o755); err != nil {
				return err
			}
			continue
		}
		if err := os.MkdirAll(filepath.Dir(p), 0o755); err != nil {
			return err
		}
		rc, err := f.Open()
		if err != nil {
			return err
		}
		out, err := os.Create(p)
		if err != nil {
			rc.Close()
			return err
		}
		_, err = io.Copy(out, rc)
		out.Close()
		rc.Close()
		if err != nil {
			return err
		}
	}
	return nil
}

func pause() {
	say("")
	say("Enter 키를 누르면 창이 닫힙니다.")
	bufio.NewReader(os.Stdin).ReadString('\n')
}

func main() {
	noElevate := len(os.Args) > 1 && os.Args[1] == "-noelevate" // 시험용: 권한을 올리지 않고 그대로 진행
	if !isAdmin() && !noElevate {
		say("Play N Control 설치 " + version)
		say("관리자 권한이 필요합니다. 윈도우 확인 창에서 '예'를 눌러 주세요.")
		if !elevate() {
			say("관리자 권한을 받지 못해 멈춥니다. 다시 실행해 '예'를 눌러 주세요.")
			pause()
			os.Exit(1)
		}
		return
	}
	say("=== Play N Control 설치 " + version + " ===")
	dir, err := os.MkdirTemp("", "playn-kit-")
	if err == nil {
		defer os.RemoveAll(dir)
		err = unpack(dir)
	}
	if err != nil {
		say("설치 파일을 풀지 못했습니다: " + err.Error())
		pause()
		os.RemoveAll(dir)
		os.Exit(1)
	}
	ps := filepath.Join(os.Getenv("WINDIR"), "System32", "WindowsPowerShell", "v1.0", "powershell.exe")
	cmd := exec.Command(ps, "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", filepath.Join(dir, "PlayN-Control", "QuickInstall.ps1"))
	cmd.Stdin, cmd.Stdout, cmd.Stderr = os.Stdin, os.Stdout, os.Stderr
	if err := cmd.Run(); err != nil {
		say("설치 스크립트가 오류로 끝났습니다: " + err.Error())
	}
	pause()
}
