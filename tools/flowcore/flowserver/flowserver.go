// filename: server/flowserver/flowserver.go  (FlowCore)
// The optional single-binary shop server shared by the Flow estimators.
//
// Each app embeds its own web files and calls Run() from a short main.go:
// shared bids and one shared parts/labor library for every estimator on the
// shop LAN, stored as plain JSON files. A static server (serve.py) runs the
// same app without any of this; work then saves in each browser.
package flowserver

import (
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"
)

// App describes one Flow app to serve.
type App struct {
	Name    string   // shown at startup, e.g. "RailFlow Estimator"
	Slug    string   // binary / data name, e.g. "railflow"
	Version string   // the app version (kept in step with js/version.js)
	Port    int      // default port, e.g. 8090; the next free one is used if busy
	FS      fs.FS    // the embedded web files (//go:embed in the app's main.go)
	Roots   []string // top-level files/folders that may be served; never main.go, data/, .git
}

// noCache are the suffixes the browser must re-check on every load.
var noCache = []string{".html", ".js", ".css", ".md"}

var idRe = regexp.MustCompile(`^[A-Za-z0-9_-]{1,64}$`)

type store struct {
	dir string
	mu  sync.Mutex
}

type savedProject struct {
	Project   json.RawMessage        `json:"project"`
	Summary   map[string]interface{} `json:"summary"`
	UpdatedAt int64                  `json:"updatedAt"`
}

func (s *store) projDir() string { return filepath.Join(s.dir, "projects") }

// writeAtomic writes to a temp file then renames, keeping one .bak of the previous version.
func (s *store) writeAtomic(path string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	if _, err := os.Stat(path); err == nil {
		_ = os.Rename(path, path+".bak")
	}
	tmp := path + ".tmp"
	if err := os.WriteFile(tmp, data, 0o644); err != nil {
		return err
	}
	return os.Rename(tmp, path)
}

func writeJSON(w http.ResponseWriter, code int, v interface{}) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(v)
}

func fail(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}

func readBody(w http.ResponseWriter, r *http.Request) ([]byte, error) {
	b, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 20<<20))
	if err != nil {
		return nil, err
	}
	if !json.Valid(b) {
		return nil, errors.New("body is not valid JSON")
	}
	return b, nil
}

func (s *store) listProjects(w http.ResponseWriter, _ *http.Request) {
	entries, err := os.ReadDir(s.projDir())
	if err != nil && !os.IsNotExist(err) {
		fail(w, 500, err.Error())
		return
	}
	out := []map[string]interface{}{}
	for _, e := range entries {
		if e.IsDir() || !strings.HasSuffix(e.Name(), ".json") {
			continue
		}
		b, err := os.ReadFile(filepath.Join(s.projDir(), e.Name()))
		if err != nil {
			continue
		}
		var sp savedProject
		if json.Unmarshal(b, &sp) != nil {
			continue
		}
		var meta struct {
			ID   string `json:"id"`
			Meta struct {
				Name   string `json:"name"`
				Client string `json:"client"`
			} `json:"meta"`
		}
		_ = json.Unmarshal(sp.Project, &meta)
		row := map[string]interface{}{}
		for k, v := range sp.Summary {
			row[k] = v
		}
		row["id"], row["name"], row["client"], row["updatedAt"] = meta.ID, meta.Meta.Name, meta.Meta.Client, sp.UpdatedAt
		out = append(out, row)
	}
	sort.Slice(out, func(i, j int) bool {
		a, _ := out[i]["updatedAt"].(int64)
		b, _ := out[j]["updatedAt"].(int64)
		return a > b
	})
	writeJSON(w, 200, out)
}

func (s *store) getProject(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !idRe.MatchString(id) {
		fail(w, 400, "bad id")
		return
	}
	b, err := os.ReadFile(filepath.Join(s.projDir(), id+".json"))
	if err != nil {
		fail(w, 404, "not found")
		return
	}
	var sp savedProject
	if err := json.Unmarshal(b, &sp); err != nil {
		fail(w, 500, "corrupt file")
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_, _ = w.Write(sp.Project)
}

func (s *store) putProject(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !idRe.MatchString(id) {
		fail(w, 400, "bad id")
		return
	}
	b, err := readBody(w, r)
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	var in savedProject
	if err := json.Unmarshal(b, &in); err != nil || len(in.Project) == 0 {
		fail(w, 400, "expected {project, summary}")
		return
	}
	in.UpdatedAt = time.Now().UnixMilli()
	data, _ := json.MarshalIndent(in, "", " ")
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.writeAtomic(filepath.Join(s.projDir(), id+".json"), data); err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]interface{}{"ok": true, "updatedAt": in.UpdatedAt})
}

func (s *store) deleteProject(w http.ResponseWriter, r *http.Request) {
	id := r.PathValue("id")
	if !idRe.MatchString(id) {
		fail(w, 400, "bad id")
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	p := filepath.Join(s.projDir(), id+".json")
	// keep a recoverable copy instead of hard-deleting
	trash := filepath.Join(s.dir, "deleted")
	_ = os.MkdirAll(trash, 0o755)
	if err := os.Rename(p, filepath.Join(trash, fmt.Sprintf("%s-%d.json", id, time.Now().Unix()))); err != nil && !os.IsNotExist(err) {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func (s *store) getLibrary(w http.ResponseWriter, _ *http.Request) {
	b, err := os.ReadFile(filepath.Join(s.dir, "library.json"))
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if err != nil {
		_, _ = w.Write([]byte("null"))
		return
	}
	_, _ = w.Write(b)
}

func (s *store) putLibrary(w http.ResponseWriter, r *http.Request) {
	b, err := readBody(w, r)
	if err != nil {
		fail(w, 400, err.Error())
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	if err := s.writeAtomic(filepath.Join(s.dir, "library.json"), b); err != nil {
		fail(w, 500, err.Error())
		return
	}
	writeJSON(w, 200, map[string]bool{"ok": true})
}

func lanURLs(port int) []string {
	var out []string
	ifs, _ := net.Interfaces()
	for _, i := range ifs {
		if i.Flags&net.FlagUp == 0 || i.Flags&net.FlagLoopback != 0 {
			continue
		}
		addrs, _ := i.Addrs()
		for _, a := range addrs {
			if ipn, ok := a.(*net.IPNet); ok && ipn.IP.To4() != nil {
				out = append(out, fmt.Sprintf("http://%s:%d", ipn.IP.String(), port))
			}
		}
	}
	return out
}

// listen binds addr; when the port was not chosen explicitly and is busy,
// it walks forward to the next free port (same behaviour as serve.py).
func listen(addr string, explicit bool) (net.Listener, error) {
	host, portStr, err := net.SplitHostPort(addr)
	if err != nil {
		return nil, err
	}
	port, err := strconv.Atoi(portStr)
	if err != nil {
		return nil, err
	}
	tries := 1
	if !explicit {
		tries = 50
	}
	var last error
	for p := port; p < port+tries; p++ {
		ln, err := net.Listen("tcp", net.JoinHostPort(host, strconv.Itoa(p)))
		if err == nil {
			return ln, nil
		}
		last = err
	}
	return nil, last
}

// Handler builds the HTTP handler: the JSON API plus the app's own files.
// Split from Run so it can be tested without a port or flags.
func Handler(app App, dataDir string, static fs.FS) (http.Handler, error) {
	if err := os.MkdirAll(filepath.Join(dataDir, "projects"), 0o755); err != nil {
		return nil, fmt.Errorf("cannot create data folder: %w", err)
	}
	s := &store{dir: dataDir}
	roots := map[string]bool{}
	for _, r := range app.Roots {
		roots[r] = true
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/health", func(w http.ResponseWriter, _ *http.Request) {
		writeJSON(w, 200, map[string]interface{}{"ok": true, "version": app.Version, "mode": "server"})
	})
	mux.HandleFunc("GET /api/projects", s.listProjects)
	mux.HandleFunc("GET /api/projects/{id}", s.getProject)
	mux.HandleFunc("PUT /api/projects/{id}", s.putProject)
	mux.HandleFunc("DELETE /api/projects/{id}", s.deleteProject)
	mux.HandleFunc("GET /api/library", s.getLibrary)
	mux.HandleFunc("PUT /api/library", s.putLibrary)
	files := http.FileServer(http.FS(static))
	mux.Handle("/", http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		top := strings.SplitN(strings.TrimPrefix(r.URL.Path, "/"), "/", 2)[0]
		if top != "" && !roots[top] {
			http.NotFound(w, r) // in -dev mode the disk root is the repo: keep data/, .git, tools/ private
			return
		}
		if top == "" || hasAnySuffix(r.URL.Path, noCache) {
			w.Header().Set("Cache-Control", "no-cache")
		}
		files.ServeHTTP(w, r)
	}))

	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.HasPrefix(r.URL.Path, "/api/") && r.Method != http.MethodGet {
			log.Printf("%s %s from %s", r.Method, r.URL.Path, r.RemoteAddr)
		}
		mux.ServeHTTP(w, r)
	}), nil
}

func hasAnySuffix(p string, sfx []string) bool {
	for _, s := range sfx {
		if strings.HasSuffix(p, s) {
			return true
		}
	}
	return false
}

// Run parses the standard flags (-addr, -data, -dev) and serves the app until it fails.
//
//	go run .                 -> http://localhost:<port> (next free port if busy)
//	go build -o <slug> .     -> one file with the app embedded; copy it anywhere
//	<slug> -addr :9000 -data D:\Data
//	<slug> -dev              -> serve the app files from disk (edit JS without rebuilding)
func Run(app App) {
	def := fmt.Sprintf(":%d", app.Port)
	addr := flag.String("addr", def, fmt.Sprintf("listen address host:port. 127.0.0.1:%d keeps it on this machine; :%d opens it to the LAN", app.Port, app.Port))
	dataDir := flag.String("data", "data", "folder for bids and the shared library")
	dev := flag.Bool("dev", false, "serve the app files from disk instead of the embedded copy")
	flag.Parse()
	explicit := false
	flag.Visit(func(f *flag.Flag) {
		if f.Name == "addr" {
			explicit = true
		}
	})

	static := app.FS
	if *dev {
		static = os.DirFS(".")
	}
	h, err := Handler(app, *dataDir, static)
	if err != nil {
		log.Fatal(err)
	}

	ln, err := listen(*addr, explicit)
	if err != nil {
		log.Fatalf("cannot listen on %s: %v", *addr, err)
	}
	port := ln.Addr().(*net.TCPAddr).Port
	host, _, _ := net.SplitHostPort(*addr)
	abs, _ := filepath.Abs(*dataDir)
	fmt.Printf("\n  %s %s%s\n  data:   %s\n  local:  http://localhost:%d\n", app.Name, app.Version, map[bool]string{true: " (dev: serving files from disk)"}[*dev], abs, port)
	if host == "" || host == "0.0.0.0" {
		for _, u := range lanURLs(port) {
			fmt.Printf("  LAN:    %s\n", u)
		}
	} else {
		fmt.Printf("  (bound to %s only — use -addr :%d to share it on the LAN)\n", host, port)
	}
	fmt.Println()
	srv := &http.Server{Handler: h, ReadHeaderTimeout: 10 * time.Second}
	log.Fatal(srv.Serve(ln))
}
