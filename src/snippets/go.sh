git clone https://github.com/breeso/bree ~/bree
export CGO_LDFLAGS="-L$(bash ~/bree/scripts/libbree.sh)"
go get github.com/breeso/bree-go@main
go generate ./...
