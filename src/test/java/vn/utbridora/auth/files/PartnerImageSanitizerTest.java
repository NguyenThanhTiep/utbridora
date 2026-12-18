package vn.utbridora.auth.files;
import java.io.*;import java.awt.image.BufferedImage;import java.nio.charset.StandardCharsets;import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;import org.springframework.mock.web.MockMultipartFile;
import vn.utbridora.auth.operations.OperationFailure;
import static org.junit.jupiter.api.Assertions.*;
class PartnerImageSanitizerTest {
    byte[] image(String format,int w,int h)throws IOException{var out=new ByteArrayOutputStream();assertTrue(ImageIO.write(new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB),format,out));return out.toByteArray();}
    @Test void removesJpegExifPayloadAndKeepsDecodedPixels()throws Exception{
        byte[] jpeg=image("jpg",20,10),privateMetadata="Exif\0\0Synthetic GPS=private-original".getBytes(StandardCharsets.US_ASCII);var out=new ByteArrayOutputStream();out.write(jpeg,0,2);out.write(new byte[]{(byte)255,(byte)225,0,(byte)(privateMetadata.length+2)});out.write(privateMetadata);out.write(jpeg,2,jpeg.length-2);
        byte[] sanitized=PartnerImageSanitizer.sanitize(new MockMultipartFile("file","photo.jpg","image/jpeg",out.toByteArray()));
        assertFalse(new String(sanitized,StandardCharsets.ISO_8859_1).contains("GPS"));var decoded=ImageIO.read(new ByteArrayInputStream(sanitized));assertEquals(20,decoded.getWidth());assertEquals(10,decoded.getHeight());
    }
    @Test void rejectsDisguisedUnsupportedOversizedAndExcessiveDimensions()throws Exception{
        assertThrows(OperationFailure.class,()->PartnerImageSanitizer.sanitize(new MockMultipartFile("file","x.png","image/png","<svg/>".getBytes())));
        assertThrows(OperationFailure.class,()->PartnerImageSanitizer.sanitize(new MockMultipartFile("file","x.png","image/png",image("jpg",2,2))));
        assertThrows(OperationFailure.class,()->PartnerImageSanitizer.sanitize(new MockMultipartFile("file","x.png",null,image("png",2,2))));
        assertThrows(OperationFailure.class,()->PartnerImageSanitizer.sanitize(new MockMultipartFile("file","x.png","image/png",new byte[2097153])));
        assertThrows(OperationFailure.class,()->PartnerImageSanitizer.sanitize(new MockMultipartFile("file","x.png","image/png",image("png",8193,1))));
    }
}
