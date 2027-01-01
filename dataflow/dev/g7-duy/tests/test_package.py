import gzip,io,sys,tarfile,tempfile,unittest
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from package import scan_stream,scan_layers

class ImageScanTest(unittest.TestCase):
    def test_chunk_boundary_secret_is_blocked(self):
        token=b'CANARY_PRIVATE_MATERIAL'
        with self.assertRaises(RuntimeError):scan_stream(io.BytesIO(b'a'*(1024*1024-5)+token),[token])
    def test_compressed_layer_secret_is_blocked(self):
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'images.tar';raw=gzip.compress(b'prefix CANARY_LAYER_PRIVATE suffix')
            with tarfile.open(path,'w') as archive:
                info=tarfile.TarInfo('blobs/sha256/example');info.size=len(raw);archive.addfile(info,io.BytesIO(raw))
            with self.assertRaises(RuntimeError):scan_layers(path,[b'CANARY_LAYER_PRIVATE'])
    def test_clean_compressed_layer_is_scanned(self):
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'images.tar';raw=gzip.compress(b'public layer')
            with tarfile.open(path,'w') as archive:
                info=tarfile.TarInfo('blobs/sha256/example');info.size=len(raw);archive.addfile(info,io.BytesIO(raw))
            self.assertEqual(scan_layers(path,[b'CANARY_LAYER_PRIVATE']),1)

if __name__=='__main__':unittest.main()
